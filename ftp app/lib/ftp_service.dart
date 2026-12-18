import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

const videoExts = {'.mkv', '.mp4', '.avi', '.mov', '.webm', '.m4v', '.ts'};
const imageExts = {'.jpg', '.jpeg', '.png', '.webp'};

class FtpCategory {
  final String id;
  final String name;
  final String group; // movies | series
  final String url;
  final String serverName;

  FtpCategory({
    required this.id,
    required this.name,
    required this.group,
    required this.url,
    this.serverName = 'DhakaFlix',
  });

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'group': group,
        'url': url,
        'serverName': serverName,
      };

  factory FtpCategory.fromJson(Map<String, dynamic> m) => FtpCategory(
        id: m['id'] ?? '',
        name: m['name'] ?? '',
        group: m['group'] ?? 'movies',
        url: m['url'] ?? '',
        serverName: m['serverName'] ?? 'DhakaFlix',
      );
}

class MediaItem {
  final String name;
  final String url;
  final bool isDir;
  final String kind; // folder | video | image | other
  final String modified;
  final String size;
  final String? poster;
  final String group;
  final String categoryName;
  final String serverName;

  MediaItem({
    required this.name,
    required this.url,
    this.isDir = false,
    this.kind = 'folder',
    this.modified = '',
    this.size = '',
    this.poster,
    this.group = 'movies',
    this.categoryName = '',
    this.serverName = 'DhakaFlix',
  });

  Map<String, dynamic> toJson() => {
        'name': name,
        'url': url,
        'isDir': isDir,
        'kind': kind,
        'modified': modified,
        'size': size,
        'poster': poster,
        'group': group,
        'categoryName': categoryName,
        'serverName': serverName,
      };

  factory MediaItem.fromJson(Map<String, dynamic> m) => MediaItem(
        name: m['name'] ?? '',
        url: m['url'] ?? '',
        isDir: m['isDir'] ?? false,
        kind: m['kind'] ?? 'folder',
        modified: m['modified'] ?? '',
        size: m['size'] ?? '',
        poster: m['poster'],
        group: m['group'] ?? 'movies',
        categoryName: m['categoryName'] ?? '',
        serverName: m['serverName'] ?? 'DhakaFlix',
      );
}

class HeroSlide {
  final String heroCategory;
  final String title;
  final String url;
  final String group;
  final String rating;
  final String year;
  final String description;
  final String backdrop;
  final String poster;
  final String serverName;

  HeroSlide({
    required this.heroCategory,
    required this.title,
    required this.url,
    required this.group,
    this.rating = '',
    this.year = '',
    this.description = '',
    this.backdrop = '',
    this.poster = '',
    this.serverName = 'DhakaFlix',
  });
}

class ScannedServer {
  final String name;
  final String url;
  final int latencyMs;
  final bool alreadyAdded;

  ScannedServer({
    required this.name,
    required this.url,
    required this.latencyMs,
    this.alreadyAdded = false,
  });
}

class FtpService {
  static const List<Map<String, String>> knownFtpServers = [
    {'name': 'DhakaFlix', 'url': 'http://172.16.50.4/'},
    {'name': 'DhakaFlix-7', 'url': 'http://172.16.50.7/DHAKA-FLIX-7/'},
    {'name': 'DhakaFlix-14', 'url': 'http://172.16.50.14/DHAKA-FLIX-14/'},
    {'name': 'ICC FTP', 'url': 'http://10.16.100.244/'},
    {'name': 'CircleFTP', 'url': 'http://new.circleftp.net/'},
    {'name': 'CircleFTP (LAN)', 'url': 'http://15.1.1.1/'},
    {'name': 'SamOnline FTP', 'url': 'http://172.16.50.5/'},
    {'name': 'FTPBD Media', 'url': 'http://media.ftpbd.net/'},
    {'name': 'FTPBD Server 2', 'url': 'http://server2.ftpbd.net/'},
    {'name': 'DiscoveryFTP', 'url': 'http://dflix.discoveryftp.net/'},
    {'name': 'RoarZone FTP', 'url': 'http://roarzone.info/'},
    {'name': 'NaturalBD FTP', 'url': 'http://naturalbd.com/'},
    {'name': 'TimePassBD', 'url': 'http://ftp.timepassbd.live/'},
    {'name': 'CrazyCTG', 'url': 'http://crazyctg.com/'},
    {'name': 'ShowTimeBD', 'url': 'http://showtimebd.com/'},
    {'name': 'CTGFlix', 'url': 'http://ctgflix.com/'},
    {'name': 'BDIX Media (103.102)', 'url': 'http://103.102.27.170/'},
    {'name': 'BDIX Media (103.58)', 'url': 'http://103.58.73.9/'},
    {'name': 'BDIX Media (103.91)', 'url': 'http://103.91.144.230/'},
    {'name': 'BDIX Media (172.27)', 'url': 'http://172.27.27.84/'},
  ];

  static final List<FtpCategory> defaultCategories = [
    FtpCategory(id: 'eng-1080p', name: 'English Movies (1080p)', group: 'movies', url: 'http://172.16.50.14/DHAKA-FLIX-14/English%20Movies%20%281080p%29/'),
    FtpCategory(id: 'eng-movies', name: 'English Movies', group: 'movies', url: 'http://172.16.50.7/DHAKA-FLIX-7/English%20Movies/'),
    FtpCategory(id: 'hindi-movies', name: 'Hindi Movies', group: 'movies', url: 'http://172.16.50.14/DHAKA-FLIX-14/Hindi%20Movies/'),
    FtpCategory(id: 'south-hindi', name: 'South Indian (Hindi Dubbed)', group: 'movies', url: 'http://172.16.50.14/DHAKA-FLIX-14/SOUTH%20INDIAN%20MOVIES/Hindi%20Dubbed/'),
    FtpCategory(id: 'south-movies', name: 'South Indian Movies', group: 'movies', url: 'http://172.16.50.14/DHAKA-FLIX-14/SOUTH%20INDIAN%20MOVIES/South%20Movies/'),
    FtpCategory(id: 'kolkata-bangla', name: 'Kolkata Bangla Movies', group: 'movies', url: 'http://172.16.50.7/DHAKA-FLIX-7/Kolkata%20Bangla%20Movies/'),
    FtpCategory(id: 'anim-1080p', name: 'Animation Movies (1080p)', group: 'movies', url: 'http://172.16.50.14/DHAKA-FLIX-14/Animation%20Movies%20%281080p%29/'),
    FtpCategory(id: 'foreign-movies', name: 'Foreign Language Movies', group: 'movies', url: 'http://172.16.50.7/DHAKA-FLIX-7/Foreign%20Language%20Movies/'),
    FtpCategory(id: 'imdb-top250', name: 'IMDb Top-250 Movies', group: 'movies', url: 'http://172.16.50.14/DHAKA-FLIX-14/IMDb%20Top-250%20Movies/'),
    FtpCategory(id: 'tv-series', name: 'TV & WEB Series', group: 'series', url: 'http://172.16.50.12/DHAKA-FLIX-12/TV-WEB-Series/'),
    FtpCategory(id: 'korean-series', name: 'Korean TV & WEB Series', group: 'series', url: 'http://172.16.50.14/DHAKA-FLIX-14/KOREAN%20TV%20%26%20WEB%20Series/'),
    FtpCategory(id: 'anime-cartoon', name: 'Anime & Cartoon Series', group: 'series', url: 'http://172.16.50.10/DHAKA-FLIX-10/Anime%20%26%20Cartoon%20TV%20Series/'),
    FtpCategory(id: 'documentary', name: 'Documentary', group: 'series', url: 'http://172.16.50.10/DHAKA-FLIX-10/Documentary/'),
    FtpCategory(id: 'wrestling', name: 'WWE & AEW Wrestling', group: 'series', url: 'http://172.16.50.10/DHAKA-FLIX-10/WWE%20%26%20AEW%20Wrestling/'),
  ];

  final Map<String, List<MediaItem>> _dirCache = {};
  List<FtpCategory> categories = List.from(defaultCategories);
  List<MediaItem> favorites = [];
  List<MediaItem> history = [];
  Map<String, int> resumeSeconds = {};
  bool hasScannedServers = false;

  List<String> get serverNames {
    final set = <String>{};
    for (final c in categories) {
      set.add(c.serverName);
    }
    return set.toList();
  }

  Future<List<ScannedServer>> scanNetworkServers() async {
    final existingUrls = categories.map((c) => c.url.replaceAll(RegExp(r'/+$'), '').toLowerCase()).toSet();
    final existingNames = categories.map((c) => c.serverName.toLowerCase()).toSet();

    final futures = knownFtpServers.map((srv) async {
      final url = srv['url']!;
      final name = srv['name']!;
      final sw = Stopwatch()..start();
      try {
        final res = await http
            .head(Uri.parse(url), headers: {'User-Agent': 'FTPFlixMobile/1.0'})
            .timeout(const Duration(milliseconds: 2500));
        sw.stop();
        if (res.statusCode >= 200 && res.statusCode < 400) {
          final norm = url.replaceAll(RegExp(r'/+$'), '').toLowerCase();
          return ScannedServer(
            name: name,
            url: url,
            latencyMs: sw.elapsedMilliseconds,
            alreadyAdded: existingUrls.contains(norm) || existingNames.contains(name.toLowerCase()),
          );
        }
      } catch (_) {
        // Fallback GET check for servers that reject HEAD
        try {
          final sw2 = Stopwatch()..start();
          final res = await http
              .get(Uri.parse(url), headers: {'User-Agent': 'FTPFlixMobile/1.0'})
              .timeout(const Duration(milliseconds: 2500));
          sw2.stop();
          if (res.statusCode >= 200 && res.statusCode < 400) {
            final norm = url.replaceAll(RegExp(r'/+$'), '').toLowerCase();
            return ScannedServer(
              name: name,
              url: url,
              latencyMs: sw2.elapsedMilliseconds,
              alreadyAdded: existingUrls.contains(norm) || existingNames.contains(name.toLowerCase()),
            );
          }
        } catch (_) {}
      }
      return null;
    });

    final raw = await Future.wait(futures);
    final found = raw.whereType<ScannedServer>().toList()..sort((a, b) => a.latencyMs.compareTo(b.latencyMs));
    hasScannedServers = true;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('hasScannedServers', true);
    return found;
  }

  Future<void> initStorage() async {
    final prefs = await SharedPreferences.getInstance();
    hasScannedServers = prefs.getBool('hasScannedServers') ?? false;
    try {
      final favStr = prefs.getString('favorites');
      if (favStr != null) {
        favorites = (jsonDecode(favStr) as List).map((e) => MediaItem.fromJson(e)).toList();
      }
      final histStr = prefs.getString('history');
      if (histStr != null) {
        history = (jsonDecode(histStr) as List).map((e) => MediaItem.fromJson(e)).toList();
      }
      final resStr = prefs.getString('resumeSeconds');
      if (resStr != null) {
        resumeSeconds = Map<String, int>.from(jsonDecode(resStr));
      }
      final customStr = prefs.getString('customCategories');
      if (customStr != null) {
        final extras = (jsonDecode(customStr) as List).map((e) => FtpCategory.fromJson(e)).toList();
        categories = [...defaultCategories, ...extras];
      }
    } catch (_) {}
  }

  List<FtpCategory> get customCategories =>
      categories.where((c) => !defaultCategories.any((d) => d.id == c.id)).toList();

  Future<void> addCustomServer(String name, String rawUrl, String group) async {
    var clean = rawUrl.trim();
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = 'http://$clean';
    }
    if (!clean.endsWith('/')) clean = '$clean/';
    final cat = FtpCategory(
      id: 'srv-${DateTime.now().millisecondsSinceEpoch}',
      name: name.trim(),
      group: group,
      url: clean,
      serverName: name.trim(),
    );
    categories.add(cat);
    final prefs = await SharedPreferences.getInstance();
    final extras = customCategories.map((c) => c.toJson()).toList();
    await prefs.setString('customCategories', jsonEncode(extras));
  }

  Future<void> removeCustomServer(String id) async {
    categories.removeWhere((c) => c.id == id);
    final prefs = await SharedPreferences.getInstance();
    final extras = customCategories.map((c) => c.toJson()).toList();
    await prefs.setString('customCategories', jsonEncode(extras));
  }

  Future<void> toggleFavorite(MediaItem item) async {
    final exists = favorites.any((f) => f.url == item.url);
    if (exists) {
      favorites.removeWhere((f) => f.url == item.url);
    } else {
      favorites.insert(0, item);
    }
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('favorites', jsonEncode(favorites.map((e) => e.toJson()).toList()));
  }

  Future<void> recordHistory(MediaItem item) async {
    history.removeWhere((h) => h.url == item.url);
    history.insert(0, item);
    if (history.length > 30) history = history.sublist(0, 30);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('history', jsonEncode(history.map((e) => e.toJson()).toList()));
  }

  Future<void> saveResume(String url, int sec) async {
    if (sec < 5) return;
    resumeSeconds[url] = sec;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('resumeSeconds', jsonEncode(resumeSeconds));
  }

  String _decodeHtml(String s) => s
      .replaceAll('&amp;', '&')
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&quot;', '"')
      .replaceAll('&#39;', "'");

  Future<List<MediaItem>> fetchDirectory(String url, {bool force = false, String group = 'movies', String categoryName = '', String serverName = 'DhakaFlix'}) async {
    if (!force && _dirCache.containsKey(url)) return _dirCache[url]!;
    final res = await http.get(Uri.parse(url), headers: {'User-Agent': 'FTPFlixMobile/1.0'}).timeout(const Duration(seconds: 10));
    if (res.statusCode != 200) throw Exception('HTTP ${res.statusCode}');

    final html = res.body;
    final baseUri = Uri.parse(url);
    final items = <MediaItem>[];

    final h5aiRe = RegExp(
      r'<tr><td class="fb-i">[\s\S]*?</td><td class="fb-n"><a href="([^"]+)">([\s\S]*?)</a></td><td class="fb-d">([\s\S]*?)</td><td class="fb-s">([\s\S]*?)</td></tr>',
      caseSensitive: false,
    );

    for (final m in h5aiRe.allMatches(html)) {
      final rawHref = m.group(1) ?? '';
      final name = _decodeHtml((m.group(2) ?? '').trim());
      final mod = (m.group(3) ?? '').trim();
      final size = (m.group(4) ?? '').trim();
      if (rawHref == '..' || name == 'Parent Directory' || rawHref.startsWith('/_h5ai')) continue;

      final fullUrl = baseUri.resolve(rawHref).toString();
      final isDir = rawHref.endsWith('/') || size.isEmpty;
      final ext = _extOf(fullUrl);
      String kind = 'other';
      if (isDir) {
        kind = 'folder';
      } else if (videoExts.contains(ext)) {
        kind = 'video';
      } else if (imageExts.contains(ext)) {
        kind = 'image';
      }

      items.add(MediaItem(
        name: name,
        url: fullUrl,
        isDir: isDir,
        kind: kind,
        modified: mod,
        size: size,
        poster: isDir ? '${fullUrl}a_AL_.jpg' : null,
        group: group,
        categoryName: categoryName,
        serverName: serverName,
      ));
    }

    if (items.isEmpty) {
      final linkRe = RegExp(r'<a\s+href="([^"]+)"[^>]*>([^<]+)</a>', caseSensitive: false);
      for (final m in linkRe.allMatches(html)) {
        final rawHref = m.group(1) ?? '';
        final name = _decodeHtml((m.group(2) ?? '').trim());
        if (rawHref.isEmpty || rawHref.startsWith('?') || rawHref.startsWith('#') || rawHref == '../' || rawHref == '..' || name == 'Parent Directory') continue;
        final fullUrl = baseUri.resolve(rawHref).toString();
        final isDir = rawHref.endsWith('/');
        final ext = _extOf(fullUrl);
        final kind = isDir ? 'folder' : (videoExts.contains(ext) ? 'video' : (imageExts.contains(ext) ? 'image' : 'other'));
        items.add(MediaItem(
          name: name,
          url: fullUrl,
          isDir: isDir,
          kind: kind,
          poster: isDir ? '${fullUrl}a_AL_.jpg' : null,
          group: group,
          categoryName: categoryName,
          serverName: serverName,
        ));
      }
    }

    _dirCache[url] = items;
    return items;
  }

  String _extOf(String url) {
    final path = Uri.decodeComponent(Uri.parse(url).path);
    final dot = path.lastIndexOf('.');
    return dot >= 0 ? path.substring(dot).toLowerCase() : '';
  }

  Future<MediaItem?> resolveFirstVideo(String folderOrVideoUrl, {String fallbackName = 'Video'}) async {
    if (videoExts.contains(_extOf(folderOrVideoUrl))) {
      return MediaItem(name: fallbackName, url: folderOrVideoUrl, isDir: false, kind: 'video');
    }
    final entries = await fetchDirectory(folderOrVideoUrl);
    final videos = entries.where((e) => e.kind == 'video').toList();
    if (videos.isNotEmpty) return videos.first;
    final dirs = entries.where((e) => e.isDir).toList();
    if (dirs.length == 1) {
      final sub = await fetchDirectory(dirs.first.url);
      final subVids = sub.where((e) => e.kind == 'video').toList();
      if (subVids.isNotEmpty) return subVids.first;
    }
    return null;
  }

  static bool isGroupingFolder(String name) {
    final n = name.trim();
    if (RegExp(r'^\(\d{4}\)').hasMatch(n)) return true;
    if (RegExp(r'^\d{4}$').hasMatch(n)) return true;
    if (RegExp(r'TV\s*Series\s*[★♥♦♠•]', caseSensitive: false).hasMatch(n)) return true;
    if (RegExp(r'^[A-Z0-9]\s*[-–—]\s*[A-Z0-9]$', caseSensitive: false).hasMatch(n)) return true;
    return false;
  }

  Future<List<MediaItem>> fetchLatestFromCategory(FtpCategory cat, {int limit = 18}) async {
    try {
      final top = await fetchDirectory(cat.url, group: cat.group, categoryName: cat.name, serverName: cat.serverName);
      final dirs = top.where((e) => e.isDir).toList();
      if (dirs.isEmpty) return top.where((e) => e.kind == 'video').take(limit).toList();

      final hasGroup = dirs.any((d) => isGroupingFolder(d.name));
      if (!hasGroup) {
        dirs.sort((a, b) => b.modified.compareTo(a.modified));
        return dirs.take(limit).toList();
      }

      // Pick latest year folder (2026 / 2025) or first TV Series group
      final yearDirs = dirs.where((d) => RegExp(r'2026|2025|2024').hasMatch(d.name)).toList()
        ..sort((a, b) => b.name.compareTo(a.name));
      final target = yearDirs.isNotEmpty ? yearDirs.first : dirs.first;
      final children = await fetchDirectory(target.url, group: cat.group, categoryName: cat.name, serverName: cat.serverName);
      final subDirs = children.where((e) => e.isDir).toList()..sort((a, b) => b.modified.compareTo(a.modified));
      return subDirs.take(limit).toList();
    } catch (_) {
      return [];
    }
  }

  Future<Map<String, dynamic>> fetchSeriesDetails(String url, String rawTitle) async {
    final entries = await fetchDirectory(url, group: 'series');
    final directVideos = entries.where((e) => e.kind == 'video').toList()
      ..sort((a, b) => a.name.compareTo(b.name));
    final subDirs = entries.where((e) => e.isDir).toList()
      ..sort((a, b) => a.name.compareTo(b.name));

    final cleanName = rawTitle
        .replaceAll(RegExp(r'\(TV\s*Series.*?\)', caseSensitive: false), '')
        .replaceAll(RegExp(r'\(\d{4}.*?\)'), '')
        .replaceAll(RegExp(r'\[.*?\]'), '')
        .replaceAll(RegExp(r'\b(1080p|720p|480p|dual\s*audio|multi\s*audio)\b', caseSensitive: false), '')
        .trim();

    Map<String, dynamic> meta = {};
    try {
      final metaRes = await http
          .get(Uri.parse('https://v3-cinemeta.strem.io/catalog/series/top/search=${Uri.encodeComponent(cleanName)}.json'))
          .timeout(const Duration(seconds: 4));
      if (metaRes.statusCode == 200) {
        final j = jsonDecode(metaRes.body);
        if (j['metas'] is List && (j['metas'] as List).isNotEmpty) {
          meta = Map<String, dynamic>.from(j['metas'][0]);
        }
      }
    } catch (_) {}

    final seasons = directVideos.isNotEmpty
        ? [MediaItem(name: 'Season 1', url: url, isDir: true)]
        : subDirs;

    List<MediaItem> episodes = directVideos;
    if (episodes.isEmpty && subDirs.isNotEmpty) {
      final firstEntries = await fetchDirectory(subDirs.first.url, group: 'series');
      episodes = firstEntries.where((e) => e.kind == 'video').toList()
        ..sort((a, b) => a.name.compareTo(b.name));
    }

    return {
      'title': meta['name'] ?? cleanName,
      'backdrop': meta['background'] ?? '${url}a_AL_.jpg',
      'poster': meta['poster'] ?? '${url}a_AL_.jpg',
      'rating': (meta['imdbRating'] ?? '').toString(),
      'description': (meta['description'] ?? '').toString(),
      'seasons': seasons,
      'episodes': episodes,
    };
  }
}
