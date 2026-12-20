import 'package:flutter/material.dart';
import 'download_manager.dart';
import 'ftp_service.dart';
import 'player_screen.dart';
import 'theme.dart';

class SeriesScreen extends StatefulWidget {
  final FtpService service;
  final String url;
  final String title;
  final AppColors colors;
  final String lang;

  const SeriesScreen({
    super.key,
    required this.service,
    required this.url,
    required this.title,
    required this.colors,
    required this.lang,
  });

  @override
  State<SeriesScreen> createState() => _SeriesScreenState();
}

class _SeriesScreenState extends State<SeriesScreen> {
  bool _loading = true;
  String _title = '';
  String _backdrop = '';
  String _rating = '';
  String _desc = '';
  List<MediaItem> _seasons = [];
  int _seasonIdx = 0;
  List<MediaItem> _episodes = [];

  @override
  void initState() {
    super.initState();
    _title = widget.title;
    _load();
  }

  Future<void> _load() async {
    try {
      final d = await widget.service.fetchSeriesDetails(widget.url, widget.title);
      if (!mounted) return;
      setState(() {
        _title = d['title'] ?? widget.title;
        _backdrop = d['backdrop'] ?? '';
        _rating = d['rating'] ?? '';
        _desc = d['description'] ?? '';
        _seasons = List<MediaItem>.from(d['seasons'] ?? []);
        _episodes = List<MediaItem>.from(d['episodes'] ?? []);
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _switchSeason(int idx) async {
    setState(() {
      _seasonIdx = idx;
      _loading = true;
    });
    try {
      final entries = await widget.service.fetchDirectory(_seasons[idx].url, group: 'series');
      final eps = entries.where((e) => e.kind == 'video').toList()..sort((a, b) => a.name.compareTo(b.name));
      if (mounted) {
        setState(() {
          _episodes = eps;
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _playEp(int idx) {
    final ep = _episodes[idx];
    widget.service.recordHistory(MediaItem(name: ep.name, url: ep.url, poster: _backdrop, group: 'series'));
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => PlayerScreen(
          service: widget.service,
          videoUrl: ep.url,
          title: ep.name,
          episodes: _episodes,
          initialIndex: idx,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.colors;
    return Scaffold(
      backgroundColor: c.bg,
      body: CustomScrollView(
        slivers: [
          SliverAppBar(
            expandedHeight: 270,
            pinned: true,
            backgroundColor: c.elev,
            foregroundColor: c.text,
            flexibleSpace: FlexibleSpaceBar(
              background: Stack(
                fit: StackFit.expand,
                children: [
                  if (_backdrop.isNotEmpty)
                    Image.network(_backdrop, fit: BoxFit.cover, errorBuilder: (_, __, ___) => Container(color: c.card)),
                  Container(
                    decoration: const BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [Color(0x55000000), Color(0xF00A0A0E)],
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
                        Text(_title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.w900)),
                        const SizedBox(height: 6),
                        Row(
                          children: [
                            if (_rating.isNotEmpty) ...[
                              Text('⭐ $_rating  •  ', style: const TextStyle(color: Color(0xFFFBBF24), fontWeight: FontWeight.bold, fontSize: 13)),
                            ],
                            Text('${_seasons.length} Season(s)  •  ${_episodes.length} Episodes', style: const TextStyle(color: Colors.white70, fontSize: 12.5)),
                          ],
                        ),
                        const SizedBox(height: 10),
                        if (_episodes.isNotEmpty)
                          ElevatedButton.icon(
                            style: ElevatedButton.styleFrom(
                              backgroundColor: c.accent,
                              foregroundColor: c.accentText,
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(99)),
                            ),
                            onPressed: () => _playEp(0),
                            icon: const Icon(Icons.play_arrow),
                            label: Text(widget.lang == 'en' ? 'Start Watching E1' : 'এখনই দেখুন (E1)', style: const TextStyle(fontWeight: FontWeight.bold)),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          if (_desc.isNotEmpty)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                child: Text(_desc, maxLines: 3, overflow: TextOverflow.ellipsis, style: TextStyle(color: c.muted, fontSize: 13, height: 1.45)),
              ),
            ),
          if (_seasons.isNotEmpty)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    DropdownButton<int>(
                      value: _seasonIdx,
                      dropdownColor: c.elev,
                      style: TextStyle(color: c.text, fontWeight: FontWeight.bold, fontSize: 15),
                      underline: Container(height: 1, color: c.border),
                      items: List.generate(
                        _seasons.length,
                        (i) => DropdownMenuItem(value: i, child: Text(_seasons[i].name)),
                      ),
                      onChanged: (v) {
                        if (v != null && v != _seasonIdx) _switchSeason(v);
                      },
                    ),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (_episodes.isNotEmpty)
                          ElevatedButton.icon(
                            style: ElevatedButton.styleFrom(
                              backgroundColor: c.accent,
                              foregroundColor: c.accentText,
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                              minimumSize: Size.zero,
                              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                            ),
                            onPressed: () async {
                              final seasonName = _seasons[_seasonIdx].name;
                              final items = _episodes
                                  .map((ep) => (
                                        url: ep.url,
                                        title: ep.name.replaceAll(RegExp(r'\.[^.]+$'), '').replaceAll('.', ' '),
                                      ))
                                  .toList();
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(
                                  content: Text('⬇️ $seasonName ডাউনলোড কিউতে যুক্ত হয়েছে (${items.length} টি এপিসোড)'),
                                  duration: const Duration(seconds: 3),
                                ),
                              );
                              await DownloadManager.instance.downloadSeasonSequential(items);
                            },
                            icon: const Icon(Icons.download_rounded, size: 16),
                            label: Text('সব (${_episodes.length})', style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w800)),
                          ),
                        const SizedBox(width: 8),
                        Text('${_episodes.length} Ep', style: TextStyle(color: c.muted, fontSize: 12)),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          if (_loading)
            const SliverFillRemaining(child: Center(child: CircularProgressIndicator()))
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(14, 4, 14, 24),
              sliver: SliverList(
                delegate: SliverChildBuilderDelegate(
                  (_, i) {
                    final ep = _episodes[i];
                    final cleanName = ep.name.replaceAll(RegExp(r'\.[^.]+$'), '').replaceAll('.', ' ');
                    return Container(
                      margin: const EdgeInsets.only(bottom: 8),
                      decoration: BoxDecoration(
                        color: c.card,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: c.border),
                      ),
                      child: ListTile(
                        leading: Container(
                          width: 48,
                          height: 36,
                          decoration: BoxDecoration(color: c.accent.withOpacity(0.16), borderRadius: BorderRadius.circular(8)),
                          alignment: Alignment.center,
                          child: Text('E${i + 1}', style: TextStyle(color: c.accent, fontWeight: FontWeight.w800, fontSize: 12.5)),
                        ),
                        title: Text(cleanName, maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(color: c.text, fontSize: 13, fontWeight: FontWeight.w600)),
                        subtitle: ep.size.isNotEmpty ? Text(ep.size, style: TextStyle(color: c.muted, fontSize: 11.5)) : null,
                        trailing: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            AnimatedBuilder(
                              animation: DownloadManager.instance,
                              builder: (_, __) {
                                final dl = DownloadManager.instance.findTask(ep.url, cleanName);
                                final done = dl?.status == 'completed';
                                final active = dl?.status == 'downloading';
                                return IconButton(
                                  icon: active
                                      ? Text('${dl!.percent}%', style: TextStyle(color: c.accent, fontWeight: FontWeight.bold, fontSize: 11.5))
                                      : Icon(done ? Icons.download_done_rounded : Icons.download_rounded, color: done ? Colors.greenAccent : c.muted, size: 22),
                                  onPressed: () async {
                                    if (done || active) return;
                                    await DownloadManager.instance.startDownload(videoUrl: ep.url, title: cleanName);
                                    if (context.mounted) {
                                      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('⬇️ ডাউনলোড শুরু হয়েছে: $cleanName'), duration: const Duration(seconds: 2)));
                                    }
                                  },
                                );
                              },
                            ),
                            Icon(Icons.play_circle_fill, color: c.accent, size: 30),
                          ],
                        ),
                        onTap: () => _playEp(i),
                      ),
                    );
                  },
                  childCount: _episodes.length,
                ),
              ),
            ),
        ],
      ),
    );
  }
}
