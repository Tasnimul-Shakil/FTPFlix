import 'dart:convert';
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
  static const String _releaseLatestWebUrl =
      'https://github.com/Tasnimul-Shakil/FTPFlix/releases/latest';
  static const String _releaseApiUrl =
      'https://api.github.com/repos/Tasnimul-Shakil/FTPFlix/releases/latest';

  static Future<String> getCurrentVersion() async {
    try {
      final v = await _channel.invokeMethod<String>('getAppVersion');
      return (v ?? '1.0.6').trim();
    } catch (_) {
      return '1.0.6';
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

      // 1) Primary: Zero-rate-limit GitHub Releases redirect check
      String tagName = '';
      String apkUrl = '';
      String notes = '';
      int sizeBytes = 0;

      final client = http.Client();
      try {
        final req = http.Request('HEAD', Uri.parse(_releaseLatestWebUrl))
          ..followRedirects = false
          ..headers['User-Agent'] = 'FTPFlix-Mobile-Updater';
        final streamed = await client.send(req).timeout(const Duration(seconds: 8));
        final loc = streamed.headers['location'] ?? '';
        final m = RegExp(r'/releases/tag/([^/?#]+)').firstMatch(loc);
        if (m != null) {
          tagName = m.group(1)!.trim();
          apkUrl = 'https://github.com/Tasnimul-Shakil/FTPFlix/releases/download/$tagName/FTPFlix-Mobile.apk';
        }
      } finally {
        client.close();
      }

      // 2) Optional enrichment from GitHub API (release notes & exact asset size)
      try {
        final res = await http
            .get(
              Uri.parse(_releaseApiUrl),
              headers: const {
                'Accept': 'application/vnd.github+json',
                'User-Agent': 'FTPFlix-Mobile-Updater',
              },
            )
            .timeout(const Duration(seconds: 5));
        if (res.statusCode == 200) {
          final data = jsonDecode(res.body) as Map<String, dynamic>;
          final apiTag = (data['tag_name'] ?? '').toString().trim();
          if (apiTag.isNotEmpty) tagName = apiTag;
          notes = (data['body'] ?? '').toString().trim();
          final assets = (data['assets'] as List?) ?? [];
          for (final a in assets) {
            final map = a as Map<String, dynamic>;
            if ((map['name'] ?? '').toString().toLowerCase().endsWith('.apk')) {
              final u = (map['browser_download_url'] ?? '').toString();
              if (u.isNotEmpty) apkUrl = u;
              if (map['size'] is int) sizeBytes = map['size'] as int;
              break;
            }
          }
        }
      } catch (_) {}

      if (tagName.isEmpty || apkUrl.isEmpty || !_isNewer(tagName, currentVersion)) {
        return null;
      }

      return UpdateInfo(
        latestVersion: tagName.replaceFirst(RegExp(r'^[vV]'), ''),
        currentVersion: currentVersion,
        apkUrl: apkUrl,
        notes: notes,
        sizeBytes: sizeBytes,
      );
    } catch (_) {
      return null;
    }
  }

  static Future<void> openDownloadUrl(String url) async {
    try {
      await _channel.invokeMethod('openUrl', {'url': url});
    } catch (_) {}
  }

  static Future<void> showUpdateDialog(
    BuildContext context,
    UpdateInfo info,
    AppColors c,
    String lang,
  ) async {
    final isBn = lang == 'bn';
    final sizeMb = info.sizeBytes > 0 ? ' (${(info.sizeBytes / (1024 * 1024)).toStringAsFixed(1)} MB)' : '';

    await showDialog(
      context: context,
      builder: (dlgCtx) => AlertDialog(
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
                    'v${info.currentVersion} → v${info.latestVersion}$sizeMb',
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
              if (info.notes.isNotEmpty)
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
                )
              else
                Text(
                  isBn
                      ? 'নতুন ফিচার ও উন্নতিসহ FTPFlix v${info.latestVersion} এখন ডাউনলোডের জন্য প্রস্তুত।'
                      : 'FTPFlix v${info.latestVersion} is ready to download with new features and fixes.',
                  style: TextStyle(color: c.muted, fontSize: 13),
                ),
            ],
          ),
        ),
        actions: [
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
            onPressed: () async {
              Navigator.pop(dlgCtx);
              await openDownloadUrl(info.apkUrl);
            },
            icon: const Icon(Icons.download_rounded, size: 18),
            label: Text(
              isBn ? 'ডাউনলোড ও ইনস্টল' : 'Download & Install',
              style: const TextStyle(fontWeight: FontWeight.bold),
            ),
          ),
        ],
      ),
    );
  }
}
