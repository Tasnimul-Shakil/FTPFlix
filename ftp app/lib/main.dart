import 'package:flutter/material.dart';
import 'package:media_kit/media_kit.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'app_updater.dart';
import 'ftp_service.dart';
import 'player_screen.dart';
import 'series_screen.dart';
import 'theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  MediaKit.ensureInitialized();
  runApp(const FtpFlixApp());
}

class FtpFlixApp extends StatefulWidget {
  const FtpFlixApp({super.key});

  @override
  State<FtpFlixApp> createState() => _FtpFlixAppState();
}

class _FtpFlixAppState extends State<FtpFlixApp> {
  final FtpService _service = FtpService();
  final GlobalKey<NavigatorState> _navKey = GlobalKey<NavigatorState>();
  UpdateInfo? _pendingUpdate;
  AppThemeMode _themeMode = AppThemeMode.dark;
  String _lang = 'bn';
  int _tab = 0;
  String _activeServer = 'all';
  bool _catGridMode = true;

  bool _loadingHome = true;
  List<MediaItem> _engMovies = [];
  List<MediaItem> _hindiMovies = [];
  List<MediaItem> _tvSeries = [];
  List<MediaItem> _animeSeries = [];
  List<MediaItem> _customServerItems = [];

  final TextEditingController _searchCtrl = TextEditingController();
  List<MediaItem> _searchPool = [];
  List<MediaItem> _searchResults = [];

  @override
  void initState() {
    super.initState();
    _boot();
  }

  Future<void> _boot() async {
    await _service.initStorage();
    final prefs = await SharedPreferences.getInstance();
    final savedTheme = prefs.getString('theme') ?? 'dark';
    final savedLang = prefs.getString('lang') ?? 'bn';
    setState(() {
      _themeMode = savedTheme == 'light'
          ? AppThemeMode.light
          : savedTheme == 'neon'
              ? AppThemeMode.neon
              : AppThemeMode.dark;
      _lang = savedLang;
    });
    await _loadHomeShelves();
    _checkAppUpdate(manual: false);
  }

  Future<void> _checkAppUpdate({required bool manual, BuildContext? snackCtx}) async {
    final info = await AppUpdater.checkForUpdate();
    if (!mounted) return;
    if (info != null) {
      setState(() => _pendingUpdate = info);
      final dialogCtx = snackCtx ?? _navKey.currentContext;
      if (dialogCtx != null && dialogCtx.mounted) {
        AppUpdater.showUpdateDialog(dialogCtx, info, AppColors.of(_themeMode), _lang);
      }
    } else if (manual && snackCtx != null && snackCtx.mounted) {
      final cur = await AppUpdater.getCurrentVersion();
      if (!snackCtx.mounted) return;
      ScaffoldMessenger.of(snackCtx).showSnackBar(
        SnackBar(
          content: Text(
            _lang == 'bn'
                ? '✅ আপনার অ্যাপটি লেটেস্ট ভার্সনে আছে (v$cur)'
                : '✅ You are on the latest version (v$cur)',
          ),
          duration: const Duration(seconds: 2),
        ),
      );
    }
  }

  Future<void> _loadHomeShelves() async {
    setState(() => _loadingHome = true);
    final allCats = _service.categories;
    final cats = _activeServer == 'all'
        ? allCats
        : allCats.where((c) => c.serverName == _activeServer).toList();

    if (cats.isEmpty) {
      setState(() {
        _engMovies = [];
        _hindiMovies = [];
        _tvSeries = [];
        _animeSeries = [];
        _customServerItems = [];
        _loadingHome = false;
      });
      return;
    }

    if (_activeServer != 'all' && _activeServer != 'DhakaFlix') {
      final fetched = await Future.wait(cats.take(4).map((c) => _service.fetchLatestFromCategory(c, limit: 20)));
      final merged = fetched.expand((x) => x).toList();
      if (!mounted) return;
      setState(() {
        _engMovies = [];
        _hindiMovies = [];
        _tvSeries = [];
        _animeSeries = [];
        _customServerItems = merged;
        _searchPool = merged;
        _loadingHome = false;
      });
      return;
    }

    final engCat = cats.firstWhere((c) => c.id == 'eng-1080p', orElse: () => cats.first);
    final hinCat = cats.firstWhere((c) => c.id == 'hindi-movies', orElse: () => cats.first);
    final tvCat = cats.firstWhere((c) => c.id == 'tv-series', orElse: () => cats.last);
    final aniCat = cats.firstWhere((c) => c.id == 'anime-cartoon', orElse: () => cats.last);

    final extraCats = _activeServer == 'all'
        ? allCats.where((c) => c.serverName != 'DhakaFlix').take(3).toList()
        : <FtpCategory>[];

    final results = await Future.wait([
      _service.fetchLatestFromCategory(engCat, limit: 16),
      _service.fetchLatestFromCategory(hinCat, limit: 16),
      _service.fetchLatestFromCategory(tvCat, limit: 16),
      _service.fetchLatestFromCategory(aniCat, limit: 16),
      ...extraCats.map((c) => _service.fetchLatestFromCategory(c, limit: 12)),
    ]);

    final extraItems = results.length > 4 ? results.sublist(4).expand((x) => x).toList() : <MediaItem>[];

    if (!mounted) return;
    setState(() {
      _engMovies = [...results[0], ...extraItems.where((i) => i.group == 'movies')];
      _hindiMovies = results[1];
      _tvSeries = [...results[2], ...extraItems.where((i) => i.group == 'series')];
      _animeSeries = results[3];
      _customServerItems = [];
      _searchPool = [..._engMovies, ..._hindiMovies, ..._tvSeries, ..._animeSeries];
      _loadingHome = false;
    });
  }

  void _showNetworkScannerSheet(BuildContext ctx) {
    final c = AppColors.of(_themeMode);
    bool scanning = true;
    List<ScannedServer> found = [];

    showModalBottomSheet(
      context: ctx,
      backgroundColor: c.elev,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      builder: (_) => StatefulBuilder(
        builder: (sheetCtx, setSheet) {
          if (scanning && found.isEmpty) {
            _service.scanNetworkServers().then((res) {
              if (sheetCtx.mounted) {
                setSheet(() {
                  found = res;
                  scanning = false;
                });
              }
            });
          }
          return SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text('📡 চালু FTP সার্ভার স্ক্যানার', style: TextStyle(color: c.text, fontSize: 16, fontWeight: FontWeight.w800)),
                      IconButton(icon: Icon(Icons.close, color: c.muted), onPressed: () => Navigator.pop(sheetCtx)),
                    ],
                  ),
                  if (scanning)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 28),
                      child: Center(
                        child: Column(
                          children: [
                            CircularProgressIndicator(color: c.accent),
                            const SizedBox(height: 12),
                            Text('আপনার Wi-Fi নেটে ২০+ টি FTP সার্ভার চেক হচ্ছে...', style: TextStyle(color: c.muted, fontSize: 13)),
                          ],
                        ),
                      ),
                    )
                  else if (found.isEmpty)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 24),
                      child: Center(child: Text('কোনো অতিরিক্ত চালু FTP সার্ভার পাওয়া যায়নি।', style: TextStyle(color: c.muted))),
                    )
                  else
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxHeight: 360),
                      child: ListView.builder(
                        shrinkWrap: true,
                        itemCount: found.length,
                        itemBuilder: (_, i) {
                          final srv = found[i];
                          return Container(
                            margin: const EdgeInsets.only(bottom: 8),
                            decoration: BoxDecoration(color: c.card, borderRadius: BorderRadius.circular(12), border: Border.all(color: c.border)),
                            child: ListTile(
                              title: Text('🟢 ${srv.name} (${srv.latencyMs} ms)', style: TextStyle(color: c.text, fontWeight: FontWeight.bold, fontSize: 13.5)),
                              subtitle: Text(srv.url, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: c.muted, fontSize: 11.5)),
                              trailing: srv.alreadyAdded
                                  ? Text('✓ যুক্ত আছে', style: TextStyle(color: c.muted, fontSize: 12, fontWeight: FontWeight.bold))
                                  : ElevatedButton(
                                      style: ElevatedButton.styleFrom(backgroundColor: c.accent, foregroundColor: c.accentText, padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6)),
                                      onPressed: () async {
                                        await _service.addCustomServer(srv.name, srv.url, 'movies');
                                        setSheet(() {
                                          found[i] = ScannedServer(name: srv.name, url: srv.url, latencyMs: srv.latencyMs, alreadyAdded: true);
                                        });
                                        setState(() {});
                                        _loadHomeShelves();
                                      },
                                      child: const Text('➕ যুক্ত', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                                    ),
                            ),
                          );
                        },
                      ),
                    ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  Widget _buildServerSwitcherBar(BuildContext ctx, AppColors c) {
    final servers = _service.serverNames;
    return SizedBox(
      height: 44,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
        children: [
          Padding(
            padding: const EdgeInsets.only(right: 8),
            child: ChoiceChip(
              label: Text('🌐 ${_lang == 'en' ? 'All Servers' : 'সব সার্ভার'} (${servers.length})'),
              selected: _activeServer == 'all',
              selectedColor: c.accent,
              backgroundColor: c.card,
              labelStyle: TextStyle(color: _activeServer == 'all' ? c.accentText : c.text, fontWeight: FontWeight.bold, fontSize: 12),
              onSelected: (_) {
                if (_activeServer != 'all') {
                  setState(() => _activeServer = 'all');
                  _loadHomeShelves();
                }
              },
            ),
          ),
          ...servers.map((srv) => Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  label: Text('🖥️ $srv'),
                  selected: _activeServer == srv,
                  selectedColor: c.accent,
                  backgroundColor: c.card,
                  labelStyle: TextStyle(color: _activeServer == srv ? c.accentText : c.text, fontWeight: FontWeight.bold, fontSize: 12),
                  onSelected: (_) {
                    if (_activeServer != srv) {
                      setState(() => _activeServer = srv);
                      _loadHomeShelves();
                    }
                  },
                ),
              )),
          ActionChip(
            label: const Text('📡 স্ক্যান'),
            backgroundColor: c.card,
            labelStyle: TextStyle(color: c.accent, fontWeight: FontWeight.bold, fontSize: 12),
            onPressed: () => _showNetworkScannerSheet(ctx),
          ),
        ],
      ),
    );
  }

  Future<void> _setTheme(AppThemeMode mode) async {
    setState(() => _themeMode = mode);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('theme', mode.name);
  }

  Future<void> _toggleLang() async {
    final next = _lang == 'bn' ? 'en' : 'bn';
    setState(() => _lang = next);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('lang', next);
  }

  Future<void> _openItem(BuildContext ctx, MediaItem item) async {
    final c = AppColors.of(_themeMode);
    if (item.group == 'series' && item.isDir) {
      Navigator.push(
        ctx,
        MaterialPageRoute(
          builder: (_) => SeriesScreen(
            service: _service,
            url: item.url,
            title: item.name,
            colors: c,
            lang: _lang,
          ),
        ),
      );
      return;
    }

    ScaffoldMessenger.of(ctx).showSnackBar(
      SnackBar(content: Text('▶ ${item.name}...'), duration: const Duration(seconds: 2)),
    );
    try {
      final video = await _service.resolveFirstVideo(item.url, fallbackName: item.name);
      if (video == null) {
        if (ctx.mounted) {
          Navigator.push(
            ctx,
            MaterialPageRoute(
              builder: (_) => SeriesScreen(
                service: _service,
                url: item.url,
                title: item.name,
                colors: c,
                lang: _lang,
              ),
            ),
          );
        }
        return;
      }
      await _service.recordHistory(MediaItem(name: item.name, url: video.url, poster: item.poster, group: item.group));
      if (!ctx.mounted) return;
      Navigator.push(
        ctx,
        MaterialPageRoute(
          builder: (_) => PlayerScreen(service: _service, videoUrl: video.url, title: item.name),
        ),
      );
    } catch (e) {
      if (ctx.mounted) {
        ScaffoldMessenger.of(ctx).showSnackBar(SnackBar(content: Text('❌ $e')));
      }
    }
  }

  void _showAddServerDialog(BuildContext ctx) {
    final nameCtrl = TextEditingController();
    final urlCtrl = TextEditingController();
    String grp = 'movies';
    final c = AppColors.of(_themeMode);

    showDialog(
      context: ctx,
      builder: (_) => AlertDialog(
        backgroundColor: c.elev,
        title: Text(tr(_lang, 'addServer'), style: TextStyle(color: c.text, fontWeight: FontWeight.bold)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: nameCtrl,
              style: TextStyle(color: c.text),
              decoration: InputDecoration(labelText: 'Server Name', labelStyle: TextStyle(color: c.muted)),
            ),
            TextField(
              controller: urlCtrl,
              style: TextStyle(color: c.text),
              decoration: InputDecoration(labelText: 'http://...', labelStyle: TextStyle(color: c.muted)),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: Text('Cancel', style: TextStyle(color: c.muted))),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: c.accent, foregroundColor: c.accentText),
            onPressed: () async {
              if (nameCtrl.text.trim().isEmpty || urlCtrl.text.trim().isEmpty) return;
              await _service.addCustomServer(nameCtrl.text, urlCtrl.text, grp);
              if (ctx.mounted) Navigator.pop(ctx);
              setState(() {});
            },
            child: const Text('Add'),
          ),
        ],
      ),
    );
  }

  Widget _buildPosterCard(BuildContext ctx, MediaItem item, AppColors c) {
    return GestureDetector(
      onTap: () => _openItem(ctx, item),
      onLongPress: () async {
        await _service.toggleFavorite(item);
        setState(() {});
        if (ctx.mounted) {
          ScaffoldMessenger.of(ctx).showSnackBar(const SnackBar(content: Text('❤️ পছন্দের তালিকা আপডেট হয়েছে'), duration: Duration(seconds: 1)));
        }
      },
      child: Container(
        width: 126,
        margin: const EdgeInsets.only(right: 10),
        decoration: BoxDecoration(
          color: c.card,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: c.border),
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Stack(
                fit: StackFit.expand,
                children: [
                  if (item.poster != null)
                    Image.network(
                      item.poster!,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) => Center(child: Icon(item.group == 'series' ? Icons.tv : Icons.movie, color: c.muted, size: 32)),
                    )
                  else
                    Center(child: Icon(item.group == 'series' ? Icons.tv : Icons.movie, color: c.muted, size: 32)),
                  Positioned(
                    top: 6,
                    left: 6,
                    right: 6,
                    child: Align(
                      alignment: Alignment.topLeft,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(color: Colors.black87, borderRadius: BorderRadius.circular(5)),
                        child: Text(
                          _activeServer == 'all' && _service.serverNames.length > 1
                              ? '🖥️ ${item.serverName}'
                              : (item.group == 'series' ? 'TV' : 'HD'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(color: Colors.white, fontSize: 9.5, fontWeight: FontWeight.bold),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(7),
              child: Text(
                item.name,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(color: c.text, fontSize: 11.5, fontWeight: FontWeight.w600, height: 1.25),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildShelf(BuildContext ctx, String title, List<MediaItem> items, AppColors c) {
    if (items.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 16, 14, 10),
          child: Text(
            title,
            style: TextStyle(
              color: c.isNeon ? c.secondaryGlow : c.text,
              fontSize: 16.5,
              fontWeight: FontWeight.w800,
              shadows: c.isNeon ? [Shadow(color: c.secondaryGlow.withOpacity(0.6), blurRadius: 10)] : null,
            ),
          ),
        ),
        SizedBox(
          height: 222,
          child: ListView.builder(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 14),
            itemCount: items.length,
            itemBuilder: (_, i) => _buildPosterCard(ctx, items[i], c),
          ),
        ),
      ],
    );
  }

  Widget _buildHome(BuildContext ctx, AppColors c) {
    if (_loadingHome) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            CircularProgressIndicator(color: c.accent),
            const SizedBox(height: 12),
            Text(tr(_lang, 'loading'), style: TextStyle(color: c.muted)),
          ],
        ),
      );
    }

    final heroItem = _customServerItems.isNotEmpty
        ? _customServerItems.first
        : (_engMovies.isNotEmpty ? _engMovies.first : (_hindiMovies.isNotEmpty ? _hindiMovies.first : null));

    final scopedHistory = _activeServer == 'all'
        ? _service.history
        : _service.history.where((h) => h.serverName == _activeServer).toList();

    return RefreshIndicator(
      onRefresh: _loadHomeShelves,
      color: c.accent,
      child: ListView(
        padding: const EdgeInsets.only(bottom: 24),
        children: [
          _buildServerSwitcherBar(ctx, c),
          if (heroItem != null)
            GestureDetector(
              onTap: () => _openItem(ctx, heroItem),
              child: Container(
                height: 250,
                margin: const EdgeInsets.fromLTRB(14, 12, 14, 6),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: c.isNeon ? c.secondaryGlow : c.border, width: c.isNeon ? 1.5 : 1),
                  boxShadow: c.isNeon ? [BoxShadow(color: c.secondaryGlow.withOpacity(0.28), blurRadius: 20)] : null,
                ),
                clipBehavior: Clip.antiAlias,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    if (heroItem.poster != null)
                      Image.network(heroItem.poster!, fit: BoxFit.cover, errorBuilder: (_, __, ___) => Container(color: c.card)),
                    Container(
                      decoration: const BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [Color(0x22000000), Color(0xF00B0B10)],
                        ),
                      ),
                    ),
                    Positioned(
                      left: 16,
                      right: 16,
                      bottom: 16,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(color: const Color(0xFFE50914), borderRadius: BorderRadius.circular(6)),
                            child: const Text('🔥 TRENDING ON SERVER', style: TextStyle(color: Colors.white, fontSize: 10.5, fontWeight: FontWeight.bold)),
                          ),
                          const SizedBox(height: 8),
                          Text(heroItem.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w900)),
                          const SizedBox(height: 10),
                          ElevatedButton.icon(
                            style: ElevatedButton.styleFrom(backgroundColor: c.accent, foregroundColor: c.accentText, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10))),
                            onPressed: () => _openItem(ctx, heroItem),
                            icon: const Icon(Icons.play_arrow),
                            label: Text(tr(_lang, 'watchNow'), style: const TextStyle(fontWeight: FontWeight.bold)),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          if (scopedHistory.isNotEmpty) _buildShelf(ctx, tr(_lang, 'recent'), scopedHistory, c),
          if (_customServerItems.isNotEmpty) _buildShelf(ctx, '🖥️ $_activeServer', _customServerItems, c),
          _buildShelf(ctx, tr(_lang, 'movies'), _engMovies, c),
          _buildShelf(ctx, tr(_lang, 'indian'), _hindiMovies, c),
          _buildShelf(ctx, tr(_lang, 'series'), _tvSeries, c),
          _buildShelf(ctx, tr(_lang, 'anime'), _animeSeries, c),
        ],
      ),
    );
  }

  Widget _buildSearch(BuildContext ctx, AppColors c) {
    return Padding(
      padding: const EdgeInsets.all(14),
      child: Column(
        children: [
          TextField(
            controller: _searchCtrl,
            style: TextStyle(color: c.text),
            decoration: InputDecoration(
              hintText: tr(_lang, 'searchHint'),
              hintStyle: TextStyle(color: c.muted),
              prefixIcon: Icon(Icons.search, color: c.muted),
              filled: true,
              fillColor: c.card,
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: c.border)),
              enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide(color: c.border)),
            ),
            onChanged: (q) {
              final query = q.trim().toLowerCase();
              setState(() {
                _searchResults = query.isEmpty
                    ? []
                    : _searchPool.where((i) => i.name.toLowerCase().contains(query)).toList();
              });
            },
          ),
          const SizedBox(height: 14),
          Expanded(
            child: _searchResults.isEmpty
                ? Center(child: Text(tr(_lang, 'empty'), style: TextStyle(color: c.muted)))
                : GridView.builder(
                    gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 3, childAspectRatio: 0.56, crossAxisSpacing: 10, mainAxisSpacing: 10),
                    itemCount: _searchResults.length,
                    itemBuilder: (_, i) => _buildPosterCard(ctx, _searchResults[i], c),
                  ),
          ),
        ],
      ),
    );
  }

  static const List<List<Color>> _artPalettes = [
    [Color(0xFF1D3557), Color(0xFF0B132B)],
    [Color(0xFF6B2D1B), Color(0xFF1F0D08)],
    [Color(0xFF2D4739), Color(0xFF0E1C15)],
    [Color(0xFF4A2545), Color(0xFF180C1C)],
    [Color(0xFF5C4014), Color(0xFF1B1306)],
    [Color(0xFF1E3A5F), Color(0xFF0D1B2A)],
    [Color(0xFF611C35), Color(0xFF1E0911)],
    [Color(0xFF264653), Color(0xFF0B161B)],
  ];

  Widget _buildCategories(BuildContext ctx, AppColors c) {
    final visibleCats = _activeServer == 'all'
        ? _service.categories
        : _service.categories.where((cat) => cat.serverName == _activeServer).toList();

    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        Row(
          children: [
            Expanded(
              child: ElevatedButton.icon(
                style: ElevatedButton.styleFrom(backgroundColor: c.accent, foregroundColor: c.accentText, padding: const EdgeInsets.symmetric(vertical: 11), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
                onPressed: () => _showNetworkScannerSheet(ctx),
                icon: const Icon(Icons.radar, size: 19),
                label: const Text('অটো-স্ক্যান', style: TextStyle(fontWeight: FontWeight.bold)),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: OutlinedButton.icon(
                style: OutlinedButton.styleFrom(foregroundColor: c.text, side: BorderSide(color: c.border), padding: const EdgeInsets.symmetric(vertical: 11), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
                onPressed: () => _showAddServerDialog(ctx),
                icon: const Icon(Icons.add, size: 19),
                label: Text(tr(_lang, 'addServer'), overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12.5)),
              ),
            ),
            const SizedBox(width: 6),
            IconButton(
              icon: Icon(_catGridMode ? Icons.view_list_rounded : Icons.grid_view_rounded, color: c.accent),
              onPressed: () => setState(() => _catGridMode = !_catGridMode),
            ),
          ],
        ),
        const SizedBox(height: 12),
        if (_catGridMode)
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 2,
              childAspectRatio: 1.38,
              crossAxisSpacing: 10,
              mainAxisSpacing: 10,
            ),
            itemCount: visibleCats.length,
            itemBuilder: (_, i) {
              final cat = visibleCats[i];
              final pal = _artPalettes[cat.name.hashCode.abs() % _artPalettes.length];
              return GestureDetector(
                onTap: () => Navigator.push(
                  ctx,
                  MaterialPageRoute(builder: (_) => FolderBrowserScreen(service: _service, url: cat.url, title: cat.name, group: cat.group, colors: c, lang: _lang, onOpenItem: _openItem)),
                ),
                child: Container(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: pal),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: c.border),
                  ),
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Icon(cat.group == 'series' ? Icons.tv_rounded : Icons.movie_creation_rounded, color: Colors.white70, size: 24),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                            decoration: BoxDecoration(color: Colors.black38, borderRadius: BorderRadius.circular(99)),
                            child: Text(cat.serverName, style: const TextStyle(color: Colors.white70, fontSize: 10, fontWeight: FontWeight.w600)),
                          ),
                        ],
                      ),
                      Text(cat.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 14, height: 1.2)),
                    ],
                  ),
                ),
              );
            },
          )
        else
          ...visibleCats.map((cat) => Container(
                margin: const EdgeInsets.only(bottom: 8),
                decoration: BoxDecoration(color: c.card, borderRadius: BorderRadius.circular(12), border: Border.all(color: c.border)),
                child: ListTile(
                  leading: Icon(cat.group == 'series' ? Icons.tv : Icons.movie, color: c.accent),
                  title: Text(cat.name, style: TextStyle(color: c.text, fontWeight: FontWeight.w600, fontSize: 14)),
                  subtitle: Text(cat.serverName, style: TextStyle(color: c.muted, fontSize: 11.5)),
                  trailing: Icon(Icons.chevron_right, color: c.muted),
                  onTap: () => Navigator.push(
                    ctx,
                    MaterialPageRoute(builder: (_) => FolderBrowserScreen(service: _service, url: cat.url, title: cat.name, group: cat.group, colors: c, lang: _lang, onOpenItem: _openItem)),
                  ),
                ),
              )),
      ],
    );
  }

  Widget _buildLibrary(BuildContext ctx, AppColors c) {
    return ListView(
      padding: const EdgeInsets.only(bottom: 24),
      children: [
        _buildShelf(ctx, tr(_lang, 'favorites'), _service.favorites, c),
        _buildShelf(ctx, tr(_lang, 'history'), _service.history, c),
        if (_service.favorites.isEmpty && _service.history.isEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 120),
            child: Center(child: Text(tr(_lang, 'empty'), style: TextStyle(color: c.muted))),
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = AppColors.of(_themeMode);
    return MaterialApp(
      navigatorKey: _navKey,
      debugShowCheckedModeBanner: false,
      title: 'FTPFlix',
      theme: ThemeData(scaffoldBackgroundColor: c.bg, useMaterial3: true),
      home: Builder(
        builder: (ctx) => Scaffold(
          backgroundColor: c.bg,
          appBar: AppBar(
            backgroundColor: c.bg,
            elevation: 0,
            title: Row(
              children: [
                Container(
                  width: 30,
                  height: 30,
                  decoration: BoxDecoration(
                    color: c.accent,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  alignment: Alignment.center,
                  child: Icon(Icons.play_arrow, color: c.accentText, size: 20),
                ),
                const SizedBox(width: 8),
                Text.rich(
                  TextSpan(
                    text: 'FTP',
                    style: TextStyle(color: c.text, fontWeight: FontWeight.w900, fontSize: 19),
                    children: [TextSpan(text: 'Flix', style: TextStyle(color: c.isNeon ? c.secondaryGlow : c.accent))],
                  ),
                ),
              ],
            ),
            actions: [
              IconButton(
                icon: Stack(
                  clipBehavior: Clip.none,
                  children: [
                    Icon(Icons.system_update_outlined, color: _pendingUpdate != null ? Colors.greenAccent : c.muted),
                    if (_pendingUpdate != null)
                      Positioned(
                        right: -2,
                        top: -2,
                        child: Container(
                          width: 9,
                          height: 9,
                          decoration: const BoxDecoration(color: Colors.redAccent, shape: BoxShape.circle),
                        ),
                      ),
                  ],
                ),
                tooltip: _lang == 'bn' ? 'আপডেট চেক করুন' : 'Check for Updates',
                onPressed: () {
                  if (_pendingUpdate != null) {
                    AppUpdater.showUpdateDialog(ctx, _pendingUpdate!, c, _lang);
                  } else {
                    _checkAppUpdate(manual: true, snackCtx: ctx);
                  }
                },
              ),
              IconButton(
                icon: Icon(Icons.radar, color: c.accent),
                tooltip: 'Auto-Scan FTP Servers',
                onPressed: () => _showNetworkScannerSheet(ctx),
              ),
              TextButton(
                onPressed: _toggleLang,
                child: Text(_lang == 'bn' ? 'বাংলা/EN' : 'EN/বাংলা', style: TextStyle(color: c.text, fontSize: 12, fontWeight: FontWeight.bold)),
              ),
              PopupMenuButton<AppThemeMode>(
                icon: Icon(Icons.palette_outlined, color: c.accent),
                color: c.elev,
                onSelected: _setTheme,
                itemBuilder: (_) => [
                  PopupMenuItem(value: AppThemeMode.dark, child: Text('🌙 Dark', style: TextStyle(color: c.text))),
                  PopupMenuItem(value: AppThemeMode.light, child: Text('☀️ Light', style: TextStyle(color: c.text))),
                  PopupMenuItem(value: AppThemeMode.neon, child: Text('⚡ Neon', style: TextStyle(color: c.text))),
                ],
              ),
            ],
          ),
          body: IndexedStack(
            index: _tab,
            children: [
              _buildHome(ctx, c),
              _buildSearch(ctx, c),
              _buildCategories(ctx, c),
              _buildLibrary(ctx, c),
            ],
          ),
          bottomNavigationBar: NavigationBar(
            backgroundColor: c.elev,
            indicatorColor: c.accent.withOpacity(0.2),
            selectedIndex: _tab,
            onDestinationSelected: (i) => setState(() => _tab = i),
            destinations: [
              NavigationDestination(icon: Icon(Icons.home_outlined, color: c.muted), selectedIcon: Icon(Icons.home, color: c.accent), label: tr(_lang, 'home')),
              NavigationDestination(icon: Icon(Icons.search, color: c.muted), selectedIcon: Icon(Icons.search, color: c.accent), label: tr(_lang, 'search')),
              NavigationDestination(icon: Icon(Icons.folder_outlined, color: c.muted), selectedIcon: Icon(Icons.folder, color: c.accent), label: tr(_lang, 'categories')),
              NavigationDestination(icon: Icon(Icons.favorite_outline, color: c.muted), selectedIcon: Icon(Icons.favorite, color: c.accent), label: tr(_lang, 'library')),
            ],
          ),
        ),
      ),
    );
  }
}

class FolderBrowserScreen extends StatefulWidget {
  final FtpService service;
  final String url;
  final String title;
  final String group;
  final AppColors colors;
  final String lang;
  final Future<void> Function(BuildContext, MediaItem) onOpenItem;

  const FolderBrowserScreen({
    super.key,
    required this.service,
    required this.url,
    required this.title,
    required this.group,
    required this.colors,
    required this.lang,
    required this.onOpenItem,
  });

  @override
  State<FolderBrowserScreen> createState() => _FolderBrowserScreenState();
}

class _FolderBrowserScreenState extends State<FolderBrowserScreen> {
  bool _loading = true;
  bool _isGrid = true;
  List<MediaItem> _entries = [];
  final Map<String, List<String>> _collages = {};
  String? _err;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final list = await widget.service.fetchDirectory(widget.url, group: widget.group, categoryName: widget.title);
      list.sort((a, b) => b.name.compareTo(a.name));
      if (mounted) {
        setState(() {
          _entries = list;
          _isGrid = true; // Default to Grid View everywhere!
          _loading = false;
        });
        _loadCollages(list);
      }
    } catch (e) {
      if (mounted) setState(() { _err = e.toString(); _loading = false; });
    }
  }

  Future<void> _loadCollages(List<MediaItem> list) async {
    final groupDirs = list.where((e) => e.isDir && FtpService.isGroupingFolder(e.name)).take(18).toList();
    if (groupDirs.isEmpty) return;
    await Future.wait(groupDirs.map((dir) async {
      try {
        final children = await widget.service.fetchDirectory(dir.url, group: widget.group);
        final posters = children.where((c) => c.isDir && c.poster != null).take(4).map((c) => c.poster!).toList();
        if (posters.isNotEmpty && mounted) {
          setState(() => _collages[dir.url] = posters);
        }
      } catch (_) {}
    }));
  }

  static const List<List<Color>> _folderPalettes = [
    [Color(0xFF1D3557), Color(0xFF0B132B)],
    [Color(0xFF6B2D1B), Color(0xFF1F0D08)],
    [Color(0xFF2D4739), Color(0xFF0E1C15)],
    [Color(0xFF4A2545), Color(0xFF180C1C)],
    [Color(0xFF5C4014), Color(0xFF1B1306)],
    [Color(0xFF1E3A5F), Color(0xFF0D1B2A)],
    [Color(0xFF611C35), Color(0xFF1E0911)],
    [Color(0xFF264653), Color(0xFF0B161B)],
  ];

  Widget _buildVisualCover(MediaItem e, AppColors c) {
    final pal = _folderPalettes[e.name.hashCode.abs() % _folderPalettes.length];
    final yr = RegExp(r'\b(19\d{2}|20\d{2})\b').firstMatch(e.name)?.group(1);
    final az = RegExp(r'([A-Z0-9]\s*[—–-]\s*[A-Z0-9])', caseSensitive: false).firstMatch(e.name)?.group(1);
    final bigText = yr ?? az ?? (e.kind == 'video' ? '▶' : e.name.split(' ').take(1).join());
    final collage = _collages[e.url] ?? const [];

    return Container(
      decoration: BoxDecoration(
        gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: pal),
      ),
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (collage.isNotEmpty)
            Row(
              children: collage
                  .map((p) => Expanded(
                        child: Image.network(
                          p,
                          height: double.infinity,
                          fit: BoxFit.cover,
                          errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                        ),
                      ))
                  .toList(),
            ),
          if (collage.isNotEmpty)
            Container(color: const Color(0x990A0A0E)),
          Center(
            child: Padding(
              padding: const EdgeInsets.all(6),
              child: Text(
                bigText,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 22,
                  fontWeight: FontWeight.w900,
                  letterSpacing: -0.5,
                  shadows: [Shadow(color: Colors.black87, blurRadius: 10)],
                ),
              ),
            ),
          ),
          if (e.isDir && !FtpService.isGroupingFolder(e.name) && e.poster != null)
            Image.network(
              e.poster!,
              fit: BoxFit.cover,
              errorBuilder: (_, __, ___) => const SizedBox.shrink(),
            ),
        ],
      ),
    );
  }

  void _handleTap(MediaItem e) {
    if (e.kind == 'video') {
      widget.onOpenItem(context, e);
    } else if (FtpService.isGroupingFolder(e.name)) {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => FolderBrowserScreen(service: widget.service, url: e.url, title: e.name, group: widget.group, colors: widget.colors, lang: widget.lang, onOpenItem: widget.onOpenItem),
        ),
      );
    } else {
      widget.onOpenItem(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.colors;
    return Scaffold(
      backgroundColor: c.bg,
      appBar: AppBar(
        backgroundColor: c.elev,
        foregroundColor: c.text,
        title: Text(widget.title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
        actions: [
          IconButton(
            icon: Icon(_isGrid ? Icons.view_list_rounded : Icons.grid_view_rounded, color: c.accent),
            tooltip: _isGrid ? 'List View' : 'Grid View',
            onPressed: () => setState(() => _isGrid = !_isGrid),
          ),
        ],
      ),
      body: _loading
          ? Center(child: CircularProgressIndicator(color: c.accent))
          : _err != null
              ? Center(child: Text('❌ $_err', style: TextStyle(color: c.muted)))
              : _isGrid
                  ? GridView.builder(
                      padding: const EdgeInsets.all(12),
                      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                        crossAxisCount: 3,
                        childAspectRatio: 0.57,
                        crossAxisSpacing: 10,
                        mainAxisSpacing: 10,
                      ),
                      itemCount: _entries.length,
                      itemBuilder: (_, i) {
                        final e = _entries[i];
                        return GestureDetector(
                          onTap: () => _handleTap(e),
                          child: Container(
                            decoration: BoxDecoration(
                              color: c.card,
                              borderRadius: BorderRadius.circular(11),
                              border: Border.all(color: c.border),
                            ),
                            clipBehavior: Clip.antiAlias,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Expanded(child: _buildVisualCover(e, c)),
                                Padding(
                                  padding: const EdgeInsets.all(7),
                                  child: Text(
                                    e.name,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(color: c.text, fontSize: 11.5, fontWeight: FontWeight.w600, height: 1.25),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.all(12),
                      itemCount: _entries.length,
                      itemBuilder: (_, i) {
                        final e = _entries[i];
                        return Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          decoration: BoxDecoration(color: c.card, borderRadius: BorderRadius.circular(11), border: Border.all(color: c.border)),
                          child: ListTile(
                            contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                            leading: SizedBox(
                              width: 46,
                              height: 58,
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(7),
                                child: _buildVisualCover(e, c),
                              ),
                            ),
                            title: Text(e.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(color: c.text, fontSize: 13.5, fontWeight: FontWeight.w600)),
                            subtitle: Text(e.size.isNotEmpty ? e.size : e.modified, style: TextStyle(color: c.muted, fontSize: 11.5)),
                            trailing: Icon(Icons.chevron_right, color: c.muted, size: 20),
                            onTap: () => _handleTap(e),
                          ),
                        );
                      },
                    ),
    );
  }
}
