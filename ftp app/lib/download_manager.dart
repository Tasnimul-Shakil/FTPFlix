import 'dart:async';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

class DownloadTask {
  final String id;
  final String title;
  final String videoUrl;
  final String fileName;
  final String filePath;
  String status; // downloading | completed | error | cancelled
  int downloadedBytes;
  int totalBytes;
  double speedMBs;
  String? error;
  HttpClient? _client;

  DownloadTask({
    required this.id,
    required this.title,
    required this.videoUrl,
    required this.fileName,
    required this.filePath,
    this.status = 'downloading',
    this.downloadedBytes = 0,
    this.totalBytes = 0,
    this.speedMBs = 0,
    this.error,
  });

  double get progress => totalBytes > 0 ? (downloadedBytes / totalBytes).clamp(0.0, 1.0) : 0.0;
  int get percent => (progress * 100).round();
}

class DownloadManager extends ChangeNotifier {
  static final DownloadManager instance = DownloadManager._();
  DownloadManager._();

  static const MethodChannel _ch = MethodChannel('com.ftpflix.updater');
  String? _downloadsDir;
  final Map<String, DownloadTask> _tasks = {};

  List<DownloadTask> get allDownloads => _tasks.values.toList()
    ..sort((a, b) {
      if (a.status == 'downloading' && b.status != 'downloading') return -1;
      if (b.status == 'downloading' && a.status != 'downloading') return 1;
      return b.id.compareTo(a.id);
    });

  int get activeCount => _tasks.values.where((t) => t.status == 'downloading').length;

  Future<String> getDownloadsDir() async {
    if (_downloadsDir != null) return _downloadsDir!;
    try {
      final d = await _ch.invokeMethod<String>('getDownloadsDir');
      if (d != null && d.isNotEmpty) {
        _downloadsDir = d;
        return d;
      }
    } catch (_) {}
    final fallback = '${Directory.systemTemp.path}/ftpflix_downloads';
    Directory(fallback).createSync(recursive: true);
    _downloadsDir = fallback;
    return fallback;
  }

  String _sanitize(String raw) {
    return raw.replaceAll(RegExp(r'[<>:"/\\|?*\x00-\x1F]'), '_').trim();
  }

  String _fileNameFor(String videoUrl, String title) {
    try {
      final seg = Uri.decodeComponent(Uri.parse(videoUrl).pathSegments.lastWhere((s) => s.isNotEmpty, orElse: () => ''));
      if (seg.contains('.') && seg.length > 4) return _sanitize(seg);
    } catch (_) {}
    final clean = _sanitize(title.isEmpty ? 'video' : title);
    return clean.toLowerCase().endsWith('.mp4') || clean.toLowerCase().endsWith('.mkv') ? clean : '$clean.mp4';
  }

  Future<void> init() async {
    try {
      final dir = Directory(await getDownloadsDir());
      if (!dir.existsSync()) return;
      for (final ent in dir.listSync()) {
        if (ent is File) {
          final name = ent.uri.pathSegments.last;
          if (name.endsWith('.part')) continue;
          final low = name.toLowerCase();
          if (!(low.endsWith('.mp4') || low.endsWith('.mkv') || low.endsWith('.avi') || low.endsWith('.webm') || low.endsWith('.mov'))) {
            continue;
          }
          if (_tasks.containsKey(name)) continue;
          final size = ent.lengthSync();
          _tasks[name] = DownloadTask(
            id: name,
            title: name.replaceAll(RegExp(r'\.[^.]+$'), ''),
            videoUrl: ent.path,
            fileName: name,
            filePath: ent.path,
            status: 'completed',
            downloadedBytes: size,
            totalBytes: size,
          );
        }
      }
      notifyListeners();
    } catch (_) {}
  }

  String? findLocalFile(String videoUrl, String title) {
    if (videoUrl.startsWith('/') || videoUrl.startsWith('file://')) return videoUrl;
    final expected = _fileNameFor(videoUrl, title);
    final t = _tasks[expected];
    if (t != null && t.status == 'completed' && File(t.filePath).existsSync()) {
      return t.filePath;
    }
    for (final item in _tasks.values) {
      if (item.status == 'completed' && item.videoUrl == videoUrl && File(item.filePath).existsSync()) {
        return item.filePath;
      }
    }
    return null;
  }

  DownloadTask? findTask(String videoUrl, String title) {
    final expected = _fileNameFor(videoUrl, title);
    return _tasks[expected];
  }

  Future<void> downloadSeasonSequential(List<({String url, String title})> items) async {
    for (final item in items) {
      final existing = findTask(item.url, item.title);
      if (existing != null && existing.status == 'completed') continue;
      final task = await startDownload(videoUrl: item.url, title: item.title);
      // Wait for this episode to finish (or be paused/cancelled/errored) before starting the next one
      while (task.status == 'downloading') {
        await Future.delayed(const Duration(milliseconds: 600));
      }
      if (task.status == 'paused' || task.status == 'cancelled') {
        break;
      }
    }
  }

  Future<DownloadTask> startDownload({required String videoUrl, required String title}) async {
    final dir = await getDownloadsDir();
    final fileName = _fileNameFor(videoUrl, title);
    final destPath = '$dir/$fileName';
    final partPath = '$destPath.part';

    final existing = _tasks[fileName];
    if (existing != null && (existing.status == 'downloading' || existing.status == 'completed')) {
      return existing;
    }
    if (File(destPath).existsSync()) {
      final sz = File(destPath).lengthSync();
      final done = DownloadTask(
        id: fileName,
        title: title.isNotEmpty ? title : fileName,
        videoUrl: videoUrl,
        fileName: fileName,
        filePath: destPath,
        status: 'completed',
        downloadedBytes: sz,
        totalBytes: sz,
      );
      _tasks[fileName] = done;
      notifyListeners();
      return done;
    }

    final existingBytes = File(partPath).existsSync() ? File(partPath).lengthSync() : 0;
    final task = DownloadTask(
      id: fileName,
      title: title.isNotEmpty ? title : fileName,
      videoUrl: videoUrl,
      fileName: fileName,
      filePath: destPath,
      status: 'downloading',
      downloadedBytes: existingBytes,
    );
    _tasks[fileName] = task;
    notifyListeners();

    unawaited(_runResumableDownload(task, partPath));
    return task;
  }

  void pauseDownload(String id) {
    final t = _tasks[id];
    if (t == null || t.status != 'downloading') return;
    t.status = 'paused';
    t.speedMBs = 0;
    try { t._client?.close(force: true); } catch (_) {}
    notifyListeners();
  }

  void retryDownload(String id) {
    final task = _tasks[id];
    if (task == null || task.status == 'downloading' || task.status == 'completed') return;
    task.status = 'downloading';
    task.error = null;
    notifyListeners();
    unawaited(_runResumableDownload(task, '${task.filePath}.part'));
  }

  Future<void> _runResumableDownload(DownloadTask task, String partPath) async {
    const int maxRetries = 25;
    int attempt = 0;

    while (attempt <= maxRetries && task.status != 'cancelled' && task.status != 'paused') {
      final client = HttpClient()
        ..autoUncompress = false
        ..connectionTimeout = const Duration(seconds: 20)
        ..idleTimeout = const Duration(seconds: 30);
      task._client = client;
      IOSink? sink;

      try {
        final partFile = File(partPath);
        int offset = partFile.existsSync() ? partFile.lengthSync() : 0;
        task.downloadedBytes = offset;

        final req = await client.getUrl(Uri.parse(task.videoUrl));
        req.headers.set(HttpHeaders.userAgentHeader, 'FTPFlixMobile/1.0');
        req.headers.set(HttpHeaders.acceptEncodingHeader, 'identity');
        if (offset > 0) {
          req.headers.set(HttpHeaders.rangeHeader, 'bytes=$offset-');
        }

        final resp = await req.close().timeout(const Duration(seconds: 25));

        if (resp.statusCode == 416 && task.totalBytes > 0 && offset >= task.totalBytes) {
          // Already fully downloaded
          partFile.renameSync(task.filePath);
          task.status = 'completed';
          task.speedMBs = 0;
          notifyListeners();
          return;
        }

        if (resp.statusCode != 200 && resp.statusCode != 206) {
          throw Exception('HTTP ${resp.statusCode}');
        }

        // If server ignored Range and returned 200, restart from byte 0
        if (resp.statusCode == 200 && offset > 0) {
          offset = 0;
          task.downloadedBytes = 0;
          if (partFile.existsSync()) partFile.deleteSync();
        }

        if (resp.statusCode == 206) {
          final cr = resp.headers.value(HttpHeaders.contentRangeHeader) ?? '';
          final m = RegExp(r'/(\d+)$').firstMatch(cr);
          if (m != null) {
            task.totalBytes = int.tryParse(m.group(1)!) ?? task.totalBytes;
          } else if (resp.contentLength > 0 && task.totalBytes == 0) {
            task.totalBytes = offset + resp.contentLength;
          }
        } else if (resp.contentLength > 0) {
          task.totalBytes = resp.contentLength;
        }

        sink = partFile.openWrite(mode: offset > 0 ? FileMode.append : FileMode.write);

        int lastTickMs = DateTime.now().millisecondsSinceEpoch;
        int bytesSinceTick = 0;
        int bytesThisAttempt = 0;

        await for (final chunk in resp) {
          if (task.status == 'cancelled' || task.status == 'paused') break;
          sink.add(chunk);
          task.downloadedBytes += chunk.length;
          bytesSinceTick += chunk.length;
          bytesThisAttempt += chunk.length;

          final now = DateTime.now().millisecondsSinceEpoch;
          if (now - lastTickMs >= 350) {
            final dt = (now - lastTickMs) / 1000.0;
            task.speedMBs = dt > 0 ? (bytesSinceTick / (1024 * 1024)) / dt : 0;
            lastTickMs = now;
            bytesSinceTick = 0;
            notifyListeners();
          }
        }

        await sink.flush();
        await sink.close();
        sink = null;
        client.close(force: true);
        task._client = null;

        if (task.status == 'cancelled') {
          if (partFile.existsSync()) partFile.deleteSync();
          _tasks.remove(task.id);
          notifyListeners();
          return;
        }
        if (task.status == 'paused') {
          task.speedMBs = 0;
          notifyListeners();
          return;
        }

        // Check if complete
        if (task.totalBytes == 0 || task.downloadedBytes >= task.totalBytes) {
          partFile.renameSync(task.filePath);
          task.status = 'completed';
          task.speedMBs = 0;
          if (task.totalBytes == 0) task.totalBytes = task.downloadedBytes;
          notifyListeners();
          return;
        }

        // Connection closed early by server — reset retry budget if we made progress!
        if (bytesThisAttempt > 0) {
          attempt = 0;
        } else {
          attempt++;
        }
        await Future.delayed(const Duration(milliseconds: 900));
      } catch (e) {
        try { await sink?.flush(); } catch (_) {}
        try { await sink?.close(); } catch (_) {}
        try { client.close(force: true); } catch (_) {}
        task._client = null;

        if (task.status == 'cancelled') {
          final pf = File(partPath);
          if (pf.existsSync()) pf.deleteSync();
          _tasks.remove(task.id);
          notifyListeners();
          return;
        }
        if (task.status == 'paused') {
          task.speedMBs = 0;
          notifyListeners();
          return;
        }

        attempt++;
        if (attempt > maxRetries) {
          task.status = 'error';
          task.error = 'কানেকশন বিচ্ছিন্ন হয়েছে (${task.percent}% সেভ আছে — ↻ ট্যাপ করে রিজিউম করুন)';
          task.speedMBs = 0;
          notifyListeners();
          return;
        }
        await Future.delayed(const Duration(milliseconds: 1200));
      }
    }
  }

  void cancelDownload(String id) {
    final t = _tasks[id];
    if (t == null) return;
    t.status = 'cancelled';
    try { t._client?.close(force: true); } catch (_) {}
    _tasks.remove(id);
    notifyListeners();
  }

  Future<void> deleteDownload(String id) async {
    final t = _tasks[id];
    if (t == null) return;
    if (t.status == 'downloading') {
      cancelDownload(id);
    }
    try {
      final f = File(t.filePath);
      if (f.existsSync()) f.deleteSync();
      final pf = File('${t.filePath}.part');
      if (pf.existsSync()) pf.deleteSync();
    } catch (_) {}
    _tasks.remove(id);
    notifyListeners();
  }
}
