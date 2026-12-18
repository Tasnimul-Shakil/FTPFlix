import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'theme.dart';

class UpdateInfo {
  final String latestVersion;
  final String currentVersion;
  final String apkUrl;
  final String notes;
  final int sizeBytes;

  UpdateInfo({
    required this.latestVersion,
    required this.currentVersion,
    required this.apkUrl,
    required this.notes,
    required this.sizeBytes,
  });
}

class AppUpdater {
  static const MethodChannel _channel = MethodChannel('com.ftpflix.updater');
  static const String _releaseApiUrl =
      'https://api.github.com/repos/Tasnimul-Shakil/FTPFlix/releases/latest';

  static Future<String> getCurrentVersion() async {
    try {
      final v = await _channel.invokeMethod<String>('getAppVersion');
      return (v ?? '1.0.5').trim();
    } catch (_) {
      return '1.0.5';
    }
  }

  static bool _isNewer(String latest, String current) {
    final lParts = latest.replaceFirst(RegExp(r'^[vV]'), '').split('+').first.split('.');
    final cParts = current.replaceFirst(RegExp(r'^[vV]'), '').split('+').first.split('.');
    final maxLen = lParts.length > cParts.length ? lParts.length : cParts.length;
    for (int i = 0; i < maxLen; i++) {
      final lv = i < lParts.length ? (int.tryParse(lParts[i]) ?? 0) : 0;
      final cv = i < cParts.length ? (int.tryParse(cParts[i]) ?? 0) : 0;
      if (lv > cv) return true;
      if (lv < cv) return false;
    }
    return false;
  }

  static Future<UpdateInfo?> checkForUpdate() async {
    try {
      final currentVersion = await getCurrentVersion();
      final res = await http
          .get(
            Uri.parse(_releaseApiUrl),
            headers: const {
              'Accept': 'application/vnd.github+json',
              'User-Agent': 'FTPFlix-Mobile-Updater',
            },
          )
          .timeout(const Duration(seconds: 8));
      if (res.statusCode != 200) return null;

      final data = jsonDecode(res.body) as Map<String, dynamic>;
      final tagName = (data['tag_name'] ?? '').toString().trim();
      if (tagName.isEmpty || !_isNewer(tagName, currentVersion)) return null;

      final assets = (data['assets'] as List?) ?? [];
      Map<String, dynamic>? apkAsset;
      for (final a in assets) {
        final m = a as Map<String, dynamic>;
        final name = (m['name'] ?? '').toString().toLowerCase();
        if (name.endsWith('.apk')) {
          apkAsset = m;
          break;
        }
      }
      if (apkAsset == null) return null;

      final url = (apkAsset['browser_download_url'] ?? '').toString();
      if (url.isEmpty) return null;

      return UpdateInfo(
        latestVersion: tagName.replaceFirst(RegExp(r'^[vV]'), ''),
        currentVersion: currentVersion,
        apkUrl: url,
        notes: (data['body'] ?? '').toString().trim(),
        sizeBytes: (apkAsset['size'] is int) ? apkAsset['size'] as int : 0,
      );
    } catch (_) {
      return null;
    }
  }

  static Future<void> showUpdateDialog(
    BuildContext context,
    UpdateInfo info,
    AppColors c,
    String lang,
  ) async {
    final isBn = lang == 'bn';
    bool downloading = false;
    double progress = 0;
    int downloadedBytes = 0;
    int totalBytes = info.sizeBytes;
    String? downloadedPath;
    String? statusMsg;
    String? errorMsg;

    await showDialog(
      context: context,
      barrierDismissible: !downloading,
      builder: (dlgCtx) => StatefulBuilder(
        builder: (ctx, setDlg) {
          Future<void> triggerInstall(String path) async {
            try {
              final res = await _channel.invokeMethod<String>('installApk', {'path': path});
              if (res == 'need_permission') {
                setDlg(() {
                  statusMsg = isBn
                      ? 'প্রথমে "Install unknown apps" পারমিশন চালু করে ব্যাক করুন, তারপর আবার ইনস্টল বাটনে ট্যাপ করুন।'
                      : 'Enable "Install unknown apps" permission, return here, and tap Install again.';
                });
              }
            } catch (e) {
              setDlg(() {
                errorMsg = isBn ? 'ইনস্টল শুরু করা যায়নি: $e' : 'Install failed: $e';
              });
            }
          }

          Future<void> startDownload() async {
            if (downloadedPath != null && File(downloadedPath!).existsSync()) {
              await triggerInstall(downloadedPath!);
              return;
            }
            setDlg(() {
              downloading = true;
              progress = 0;
              downloadedBytes = 0;
              errorMsg = null;
              statusMsg = isBn ? 'আপডেট ডাউনলোড হচ্ছে...' : 'Downloading update...';
            });

            http.Client? client;
            IOSink? sink;
            try {
              final cacheDir = await _channel.invokeMethod<String>('getCacheDir');
              if (cacheDir == null || cacheDir.isEmpty) {
                throw Exception('Cache dir unavailable');
              }
              final apkFile = File('$cacheDir/FTPFlix-update-${info.latestVersion}.apk');
              if (apkFile.existsSync()) apkFile.deleteSync();

              client = http.Client();
              final req = http.Request('GET', Uri.parse(info.apkUrl));
              req.headers['User-Agent'] = 'FTPFlix-Mobile-Updater';
              final resp = await client.send(req);
              if (resp.statusCode != 200) {
                throw Exception('HTTP ${resp.statusCode}');
              }
              final expected = resp.contentLength ?? info.sizeBytes;
              if (expected > 0) totalBytes = expected;

              sink = apkFile.openWrite();
              int lastUiUpdate = 0;
              await for (final chunk in resp.stream) {
                sink.add(chunk);
                downloadedBytes += chunk.length;
                final now = DateTime.now().millisecondsSinceEpoch;
                if (now - lastUiUpdate > 120 && ctx.mounted) {
                  lastUiUpdate = now;
                  setDlg(() {
                    progress = totalBytes > 0 ? (downloadedBytes / totalBytes).clamp(0.0, 1.0) : 0.0;
                  });
                }
              }
              await sink.flush();
              await sink.close();
              sink = null;

              downloadedPath = apkFile.path;
              if (ctx.mounted) {
                setDlg(() {
                  downloading = false;
                  progress = 1.0;
                  statusMsg = isBn ? 'ডাউনলোড সম্পন্ন! ইনস্টলার চালু হচ্ছে...' : 'Download complete! Launching installer...';
                });
                await triggerInstall(downloadedPath!);
              }
            } catch (e) {
              try { await sink?.close(); } catch (_) {}
              if (ctx.mounted) {
                setDlg(() {
                  downloading = false;
                  errorMsg = isBn ? 'ডাউনলোড ব্যর্থ হয়েছে: $e' : 'Download failed: $e';
                });
              }
            } finally {
              client?.close();
            }
          }

          String fmtMb(int b) => '${(b / (1024 * 1024)).toStringAsFixed(1)} MB';

          return AlertDialog(
            backgroundColor: c.elev,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(18),
              side: BorderSide(color: c.border),
            ),
            title: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: c.accent.withOpacity(0.16),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Icon(Icons.system_update, color: c.accent, size: 22),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        isBn ? 'নতুন আপডেট এসেছে!' : 'Update Available!',
                        style: TextStyle(color: c.text, fontSize: 16, fontWeight: FontWeight.w800),
                      ),
                      Text(
                        'v${info.currentVersion} → v${info.latestVersion}',
                        style: TextStyle(color: c.accent, fontSize: 12, fontWeight: FontWeight.w700),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (info.notes.isNotEmpty) ...[
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: c.card,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: c.border),
                      ),
                      child: Text(
                        info.notes.length > 350 ? '${info.notes.substring(0, 350)}...' : info.notes,
                        style: TextStyle(color: c.muted, fontSize: 12, height: 1.4),
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                  if (downloading || progress > 0) ...[
                    ClipRRect(
                      borderRadius: BorderRadius.circular(6),
                      child: LinearProgressIndicator(
                        value: totalBytes > 0 ? progress : null,
                        minHeight: 8,
                        backgroundColor: c.card,
                        valueColor: AlwaysStoppedAnimation<Color>(c.accent),
                      ),
                    ),
                    const SizedBox(height: 6),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          '${(progress * 100).toStringAsFixed(0)}%',
                          style: TextStyle(color: c.accent, fontWeight: FontWeight.bold, fontSize: 12),
                        ),
                        Text(
                          totalBytes > 0 ? '${fmtMb(downloadedBytes)} / ${fmtMb(totalBytes)}' : fmtMb(downloadedBytes),
                          style: TextStyle(color: c.muted, fontSize: 12),
                        ),
                      ],
                    ),
                  ],
                  if (statusMsg != null) ...[
                    const SizedBox(height: 8),
                    Text(statusMsg!, style: TextStyle(color: c.text, fontSize: 12)),
                  ],
                  if (errorMsg != null) ...[
                    const SizedBox(height: 8),
                    Text(errorMsg!, style: const TextStyle(color: Colors.redAccent, fontSize: 12)),
                  ],
                ],
              ),
            ),
            actions: [
              if (!downloading)
                TextButton(
                  onPressed: () => Navigator.pop(dlgCtx),
                  child: Text(isBn ? 'পরে' : 'Later', style: TextStyle(color: c.muted)),
                ),
              ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: c.accent,
                  foregroundColor: c.accentText,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                ),
                onPressed: downloading ? null : startDownload,
                icon: Icon(
                  downloadedPath != null ? Icons.install_mobile : Icons.download_rounded,
                  size: 18,
                ),
                label: Text(
                  downloading
                      ? (isBn ? 'ডাউনলোড হচ্ছে...' : 'Downloading...')
                      : downloadedPath != null
                          ? (isBn ? 'ইনস্টল করুন' : 'Install Now')
                          : (isBn ? 'ডাউনলোড ও ইনস্টল' : 'Download & Install'),
                  style: const TextStyle(fontWeight: FontWeight.bold),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}
