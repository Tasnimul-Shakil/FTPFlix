import 'dart:async';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;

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
  http.Client? _client;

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

    final task = DownloadTask(
      id: fileName,
      title: title.isNotEmpty ? title : fileName,
      videoUrl: videoUrl,
      fileName: fileName,
      filePath: destPath,
      status: 'downloading',
    );
    _tasks[fileName] = task;
    notifyListeners();

    unawaited(_runDownload(task, partPath));
    return task;
  }

  Future<void> _runDownload(DownloadTask task, String partPath) async {
    final client = http.Client();
    task._client = client;
    IOSink? sink;
    try {
      final req = http.Request('GET', Uri.parse(task.videoUrl));
      req.headers['User-Agent'] = 'FTPFlixMobile/1.0';
      final resp = await client.send(req);
      if (resp.statusCode < 200 || resp.statusCode >= 300) {
        throw Exception('HTTP ${resp.statusCode}');
      }
      task.totalBytes = resp.contentLength ?? 0;
      final partFile = File(partPath);
      if (partFile.existsSync()) partFile.deleteSync();
      sink = partFile.openWrite();

      int lastTickMs = DateTime.now().millisecondsSinceEpoch;
      int bytesSinceTick = 0;

      await for (final chunk in resp.stream) {
        if (task.status == 'cancelled') break;
        sink.add(chunk);
        task.downloadedBytes += chunk.length;
        bytesSinceTick += chunk.length;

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

      if (task.status == 'cancelled') {
        if (partFile.existsSync()) partFile.deleteSync();
        _tasks.remove(task.id);
      } else {
        partFile.renameSync(task.filePath);
        task.status = 'completed';
        task.speedMBs = 0;
        if (task.totalBytes == 0) task.totalBytes = task.downloadedBytes;
      }
      notifyListeners();
    } catch (e) {
      try { await sink?.close(); } catch (_) {}
      if (task.status != 'cancelled') {
        task.status = 'error';
        task.error = e.toString();
        task.speedMBs = 0;
        notifyListeners();
      }
    } finally {
      client.close();
      task._client = null;
    }
  }

  void cancelDownload(String id) {
    final t = _tasks[id];
    if (t == null) return;
    t.status = 'cancelled';
    try { t._client?.close(); } catch (_) {}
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
