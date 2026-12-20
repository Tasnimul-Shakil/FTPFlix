import 'dart:async';
import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:media_kit/media_kit.dart';
import 'package:media_kit_video/media_kit_video.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'download_manager.dart';
import 'ftp_service.dart';

class PlayerScreen extends StatefulWidget {
  final FtpService service;
  final String videoUrl;
  final String title;
  final List<MediaItem> episodes;
  final int initialIndex;

  const PlayerScreen({
    super.key,
    required this.service,
    required this.videoUrl,
    required this.title,
    this.episodes = const [],
    this.initialIndex = -1,
  });

  @override
  State<PlayerScreen> createState() => _PlayerScreenState();
}

class _PlayerScreenState extends State<PlayerScreen> {
  late final Player _player;
  late final VideoController _controller;
  late String _currentUrl;
  late String _currentTitle;
  late int _epIndex;

  bool _showControls = true;
  bool _isLandscape = true;
  bool _fillScreen = false;
  bool _autoNext = true;
  bool _isPlaying = true;
  bool _isBuffering = true;
  double _speed = 1.0;
  Duration _position = Duration.zero;
  Duration _duration = Duration.zero;
  Duration _buffered = Duration.zero;
  int? _videoW;
  int? _videoH;
  String? _hudText;
  Timer? _hideTimer;
  Timer? _hudTimer;
  Timer? _gestureHudTimer;
  Timer? _stallTimer;
  Timer? _holdShrinkTimer;
  int _stallRetries = 0;
  int? _pendingResumeSec;
  bool _isLocked = false;
  bool _showUnlockBtn = false;
  bool _inPip = false;
  bool _holdBarExpanded = true;

  static const MethodChannel _nativeChannel = MethodChannel('com.ftpflix.updater');
  double _volumeLevel = 0.5;
  double _brightnessLevel = 0.5;
  bool _showVolumeBar = false;
  bool _showBrightnessBar = false;

  bool _isHorizontalSeeking = false;
  double _seekPreviewSec = 0;
  int _seekDeltaSec = 0;
  bool _isHold2x = false;
  double _holdSpeed = 2.0;
  double _holdStartGlobalX = 0;
  double _holdStartSpeed = 2.0;
  static const List<double> _holdSpeedStops = [1.5, 1.75, 2.0, 2.25, 2.5, 3.0];

  final List<StreamSubscription> _subs = [];
  DateTime _lastSave = DateTime.now();

  static const _langNames = {
    'eng': 'English', 'en': 'English',
    'hin': 'Hindi', 'hi': 'Hindi',
    'ben': 'Bangla', 'bn': 'Bangla',
    'tam': 'Tamil', 'tel': 'Telugu', 'mal': 'Malayalam', 'kan': 'Kannada',
    'kor': 'Korean', 'jpn': 'Japanese', 'spa': 'Spanish', 'fre': 'French',
    'ger': 'German', 'ita': 'Italian', 'rus': 'Russian', 'chi': 'Chinese',
    'ara': 'Arabic', 'tur': 'Turkish', 'urd': 'Urdu',
  };

  @override
  void initState() {
    super.initState();
    _currentUrl = widget.videoUrl;
    _currentTitle = widget.title;
    _epIndex = widget.initialIndex;

    SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    SystemChrome.setPreferredOrientations([
      DeviceOrientation.landscapeLeft,
      DeviceOrientation.landscapeRight,
    ]);

    _player = Player(
      configuration: const PlayerConfiguration(
        bufferSize: 128 * 1024 * 1024,
      ),
    );
    _controller = VideoController(_player);
    _configureMpvNetworkBuffer();
    _initNativeLevels();
    _loadSavedHoldSpeed();
    _nativeChannel.invokeMethod('setPipEnabled', {'enabled': true}).catchError((_) {});
    _nativeChannel.setMethodCallHandler((call) async {
      if (call.method == 'onPipChanged' && mounted) {
        final inPip = call.arguments == true;
        setState(() {
          _inPip = inPip;
          if (inPip) _showControls = false;
        });
      }
    });

    _subs.add(_player.stream.playing.listen((v) {
      if (mounted) setState(() => _isPlaying = v);
    }));
    _subs.add(_player.stream.buffering.listen((v) {
      if (mounted) setState(() => _isBuffering = v);
      if (v && _isPlaying) {
        _scheduleMobileAutoReconnect();
      } else {
        _stallTimer?.cancel();
        if (!v) _stallRetries = 0;
      }
    }));
    _subs.add(_player.stream.duration.listen((d) {
      if (mounted) setState(() => _duration = d);
      if (d.inSeconds > 10 && _pendingResumeSec != null) {
        final target = _pendingResumeSec!;
        _pendingResumeSec = null;
        if (target < d.inSeconds - 10) {
          _player.seek(Duration(seconds: target));
          _flashHud('⏯ রিজিউম: ${_fmt(Duration(seconds: target))}');
          // Backup seek in case the HTTP demuxer ignored the very first seek
          Future.delayed(const Duration(milliseconds: 1400), () {
            if (mounted && _position.inSeconds < 5 && target > 15) {
              _player.seek(Duration(seconds: target));
            }
          });
        }
      }
    }));
    _subs.add(_player.stream.buffer.listen((b) {
      if (mounted) setState(() => _buffered = b);
    }));
    _subs.add(_player.stream.width.listen((w) {
      if (mounted) setState(() => _videoW = w);
    }));
    _subs.add(_player.stream.height.listen((h) {
      if (mounted) setState(() => _videoH = h);
    }));
    _subs.add(_player.stream.position.listen((pos) {
      if (mounted) setState(() => _position = pos);
      if (DateTime.now().difference(_lastSave).inSeconds >= 5 && pos.inSeconds > 5) {
        _lastSave = DateTime.now();
        widget.service.saveResume(_currentUrl, pos.inSeconds);
      }
    }));
    _subs.add(_player.stream.completed.listen((done) {
      if (done && _autoNext && _epIndex >= 0 && _epIndex < widget.episodes.length - 1) {
        _playEpisode(_epIndex + 1);
      }
    }));

    _openCurrent();
    _scheduleHide();
  }

  Future<void> _openCurrent() async {
    final localPath = DownloadManager.instance.findLocalFile(_currentUrl, _currentTitle);
    final savedSec = widget.service.resumeSeconds[_currentUrl] ??
        (localPath != null ? (widget.service.resumeSeconds[localPath] ?? 0) : 0);
    _pendingResumeSec = savedSec >= 10 ? savedSec : null;
    await _player.open(Media(localPath ?? _currentUrl));
    if (localPath != null) {
      _flashHud('💾 অফলাইন প্লেব্যাক');
    }
  }

  void _playEpisode(int idx) {
    if (idx < 0 || idx >= widget.episodes.length) return;
    final ep = widget.episodes[idx];
    setState(() {
      _epIndex = idx;
      _currentUrl = ep.url;
      _currentTitle = ep.name;
      _position = Duration.zero;
    });
    _openCurrent();
  }

  void _scheduleHide() {
    _hideTimer?.cancel();
    _hideTimer = Timer(const Duration(seconds: 4), () {
      if (mounted && _isPlaying) setState(() => _showControls = false);
    });
  }

  void _toggleControls() {
    setState(() => _showControls = !_showControls);
    if (_showControls) _scheduleHide();
  }

  void _flashHud(String txt) {
    _hudTimer?.cancel();
    setState(() => _hudText = txt);
    _hudTimer = Timer(const Duration(milliseconds: 900), () {
      if (mounted) setState(() => _hudText = null);
    });
  }

  void _seekBy(int deltaSec) {
    final next = (_position.inSeconds + deltaSec).clamp(0, _duration.inSeconds > 0 ? _duration.inSeconds : 999999);
    _player.seek(Duration(seconds: next));
    _flashHud(deltaSec > 0 ? '⏩ +${deltaSec}s' : '⏪ ${deltaSec}s');
    _scheduleHide();
  }

  void _toggleOrientation() {
    setState(() => _isLandscape = !_isLandscape);
    if (_isLandscape) {
      SystemChrome.setPreferredOrientations([DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight]);
    } else {
      SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
    }
    _scheduleHide();
  }

  String _fmt(Duration d) {
    final s = d.inSeconds;
    final h = s ~/ 3600;
    final m = (s % 3600) ~/ 60;
    final r = s % 60;
    String p(int n) => n.toString().padLeft(2, '0');
    return h > 0 ? '$h:${p(m)}:${p(r)}' : '${p(m)}:${p(r)}';
  }

  String _formatTrackName(String? lang, String? title, String fallback) {
    final lKey = (lang ?? '').trim().toLowerCase();
    final lName = _langNames[lKey] ?? (lKey.isNotEmpty && lKey != 'und' ? lKey.toUpperCase() : '');
    final cleanTitle = (title ?? '').trim();
    final isWatermark = RegExp(r'mkvc|vegamovies|katmovie|hdhub|filmyzilla|yts', caseSensitive: false).hasMatch(cleanTitle);
    if (lName.isNotEmpty) {
      if (cleanTitle.isNotEmpty && !isWatermark && !cleanTitle.toLowerCase().contains(lName.toLowerCase())) {
        return '$lName — $cleanTitle';
      }
      return lName;
    }
    if (cleanTitle.isNotEmpty && !isWatermark) return cleanTitle;
    return fallback;
  }

  String _activeAudioLabel() {
    final a = _player.state.track.audio;
    if (a.id == 'no' || a.id == 'auto') return '';
    return _formatTrackName(a.language, a.title, '');
  }

  String _videoQualityLabel() {
    final v = _player.state.track.video;
    final h = _videoH ?? v.h ?? 0;
    final w = _videoW ?? v.w ?? 0;
    if (h <= 0 && w <= 0) {
      final m = RegExp(r'\b(2160p|4K|1080p|720p|480p)\b', caseSensitive: false).firstMatch(_currentTitle);
      return m?.group(1)?.toUpperCase() ?? 'HD';
    }
    if (h >= 2000 || w >= 3800) return '4K';
    if (h >= 1000 || w >= 1900) return '1080p';
    if (h >= 700 || w >= 1260) return '720p';
    if (h >= 460 || w >= 840) return '480p';
    return '${h > 0 ? h : w}p';
  }

  void _showQualitySheet() {
    final vTracks = _player.state.tracks.video.where((t) => t.id != 'no' && t.id != 'auto').toList();
    final curVideo = _player.state.track.video;
    final w = _videoW ?? curVideo.w ?? 0;
    final h = _videoH ?? curVideo.h ?? 0;
    final qLabel = _videoQualityLabel();
    final codec = (curVideo.codec ?? '').toUpperCase();
    final audio = _activeAudioLabel();

    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xFF16161E),
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(18))),
      builder: (_) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          padding: const EdgeInsets.all(16),
          children: [
            const Text('📺 Video Quality & Info', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 15)),
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFF1E202B),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: Colors.white12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(color: const Color(0xFFEA883E), borderRadius: BorderRadius.circular(8)),
                        child: Text(qLabel, style: const TextStyle(color: Colors.black, fontWeight: FontWeight.w900, fontSize: 13)),
                      ),
                      const SizedBox(width: 10),
                      Text(
                        w > 0 && h > 0 ? '$w × $h' : 'Original Server Stream',
                        style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 14),
                      ),
                    ],
                  ),
                  if (codec.isNotEmpty || audio.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Text(
                      [if (codec.isNotEmpty) 'Codec: $codec', if (audio.isNotEmpty) 'Audio: $audio'].join('  •  '),
                      style: const TextStyle(color: Colors.white70, fontSize: 12),
                    ),
                  ],
                ],
              ),
            ),
            if (vTracks.length > 1) ...[
              const SizedBox(height: 12),
              const Text('Video Tracks', style: TextStyle(color: Colors.white70, fontWeight: FontWeight.bold, fontSize: 13)),
              ...vTracks.asMap().entries.map((entry) {
                final vt = entry.value;
                final selected = vt.id == curVideo.id;
                final label = vt.w != null && vt.h != null ? '${vt.w}×${vt.h} (${(vt.codec ?? '').toUpperCase()})' : 'Track #${entry.key + 1}';
                return ListTile(
                  dense: true,
                  leading: Icon(selected ? Icons.check_circle : Icons.videocam, color: selected ? const Color(0xFFEA883E) : Colors.white54),
                  title: Text(label, style: const TextStyle(color: Colors.white)),
                  onTap: () {
                    _player.setVideoTrack(vt);
                    Navigator.pop(context);
                    _flashHud('📺 $label');
                  },
                );
              }),
            ],
          ],
        ),
      ),
    );
  }

  Future<void> _configureMpvNetworkBuffer() async {
    try {
      final dynamic platform = _player.platform;
      await platform.setProperty('cache', 'yes');
      await platform.setProperty('demuxer-max-bytes', '134217728'); // 128 MB read-ahead
      await platform.setProperty('demuxer-max-back-bytes', '33554432'); // 32 MB back-buffer
      await platform.setProperty('cache-secs', '120'); // Buffer up to 2 min ahead
      await platform.setProperty('demuxer-readahead-secs', '120');
      await platform.setProperty('network-timeout', '20');
      await platform.setProperty(
        'stream-lavf-o',
        'reconnect=1,reconnect_streamed=1,reconnect_on_network_error=1,reconnect_delay_max=3',
      );
    } catch (_) {}
  }

  void _scheduleMobileAutoReconnect() {
    _stallTimer?.cancel();
    if (_stallRetries >= 4) return;
    _stallTimer = Timer(const Duration(seconds: 12), () async {
      if (!mounted || !_isBuffering || !_isPlaying) return;
      final localPath = DownloadManager.instance.findLocalFile(_currentUrl, _currentTitle);
      if (localPath != null) return;
      _stallRetries++;
      final resumeAt = _position;
      _flashHud('🔄 অটো-রিকানেক্ট হচ্ছে ($_stallRetries/4)...');
      await _player.open(Media(_currentUrl));
      if (resumeAt.inSeconds > 5) {
        Future.delayed(const Duration(milliseconds: 900), () {
          if (mounted) _player.seek(resumeAt);
        });
      }
    });
  }

  Future<void> _initNativeLevels() async {
    try {
      final v = await _nativeChannel.invokeMethod<double>('getVolume');
      final b = await _nativeChannel.invokeMethod<double>('getBrightness');
      if (mounted) {
        setState(() {
          if (v != null) _volumeLevel = v.clamp(0.0, 1.0);
          if (b != null) _brightnessLevel = b.clamp(0.01, 1.0);
        });
      }
    } catch (_) {}
  }

  void _scheduleGestureHudHide() {
    _gestureHudTimer?.cancel();
    _gestureHudTimer = Timer(const Duration(milliseconds: 900), () {
      if (mounted) {
        setState(() {
          _showVolumeBar = false;
          _showBrightnessBar = false;
        });
      }
    });
  }

  Future<void> _onRightVerticalDragStart(DragStartDetails details) async {
    try {
      final v = await _nativeChannel.invokeMethod<double>('getVolume');
      if (v != null) _volumeLevel = v.clamp(0.0, 1.0);
    } catch (_) {}
    _gestureHudTimer?.cancel();
    if (mounted) {
      setState(() {
        _showVolumeBar = true;
        _showBrightnessBar = false;
      });
    }
  }

  void _onRightVerticalDragUpdate(DragUpdateDetails details, double screenH) {
    final delta = -(details.delta.dy / (screenH * 0.65));
    final next = (_volumeLevel + delta).clamp(0.0, 1.0);
    setState(() {
      _volumeLevel = next;
      _showVolumeBar = true;
      _showBrightnessBar = false;
    });
    _nativeChannel.invokeMethod('setVolume', {'value': next}).catchError((_) {});
  }

  Future<void> _onLeftVerticalDragStart(DragStartDetails details) async {
    try {
      final b = await _nativeChannel.invokeMethod<double>('getBrightness');
      if (b != null) _brightnessLevel = b.clamp(0.01, 1.0);
    } catch (_) {}
    _gestureHudTimer?.cancel();
    if (mounted) {
      setState(() {
        _showBrightnessBar = true;
        _showVolumeBar = false;
      });
    }
  }

  void _onLeftVerticalDragUpdate(DragUpdateDetails details, double screenH) {
    final delta = -(details.delta.dy / (screenH * 0.65));
    final next = (_brightnessLevel + delta).clamp(0.01, 1.0);
    setState(() {
      _brightnessLevel = next;
      _showBrightnessBar = true;
      _showVolumeBar = false;
    });
    _nativeChannel.invokeMethod('setBrightness', {'value': next}).catchError((_) {});
  }

  void _onHorizontalDragStart(DragStartDetails details) {
    if (_duration.inSeconds <= 0) return;
    setState(() {
      _isHorizontalSeeking = true;
      _seekPreviewSec = _position.inSeconds.toDouble();
      _seekDeltaSec = 0;
    });
  }

  void _onHorizontalDragUpdate(DragUpdateDetails details, double screenW) {
    if (!_isHorizontalSeeking || _duration.inSeconds <= 0) return;
    final maxSec = _duration.inSeconds.toDouble();
    final step = (details.delta.dx / screenW) * 180.0;
    final next = (_seekPreviewSec + step).clamp(0.0, maxSec);
    setState(() {
      _seekPreviewSec = next;
      _seekDeltaSec = next.round() - _position.inSeconds;
    });
  }

  void _onHorizontalDragEnd(DragEndDetails details) {
    if (!_isHorizontalSeeking) return;
    final target = Duration(seconds: _seekPreviewSec.round());
    _player.seek(target);
    setState(() {
      _isHorizontalSeeking = false;
    });
    final sign = _seekDeltaSec >= 0 ? '+' : '-';
    _flashHud('${_seekDeltaSec >= 0 ? '⏩' : '⏪'} ${_fmt(target)} ($sign${_seekDeltaSec.abs()}s)');
  }

  Future<void> _loadSavedHoldSpeed() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getDouble('holdSpeed');
      if (saved != null && _holdSpeedStops.contains(saved) && mounted) {
        setState(() => _holdSpeed = saved);
      }
    } catch (_) {}
  }

  Future<void> _saveHoldSpeed(double sp) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setDouble('holdSpeed', sp);
    } catch (_) {}
  }

  void _scheduleHoldShrink() {
    _holdShrinkTimer?.cancel();
    _holdShrinkTimer = Timer(const Duration(milliseconds: 1200), () {
      if (mounted && _isHold2x) {
        setState(() => _holdBarExpanded = false);
      }
    });
  }

  void _startHold2x(LongPressStartDetails details) {
    if (_isHold2x || _isLocked || _inPip) return;
    setState(() {
      _isHold2x = true;
      _holdBarExpanded = true;
      _holdStartGlobalX = details.globalPosition.dx;
      _holdStartSpeed = _holdSpeed;
    });
    _player.setRate(_holdSpeed);
    _scheduleHoldShrink();
  }

  void _updateHold2x(LongPressMoveUpdateDetails details) {
    if (!_isHold2x || _isLocked || _inPip) return;
    final dx = details.globalPosition.dx - _holdStartGlobalX;
    final baseIdx = _holdSpeedStops.indexOf(_holdStartSpeed).clamp(0, _holdSpeedStops.length - 1);
    final stepDelta = (dx / 38.0).round();
    final nextIdx = (baseIdx + stepDelta).clamp(0, _holdSpeedStops.length - 1);
    final nextSpeed = _holdSpeedStops[nextIdx];
    if (nextSpeed != _holdSpeed || !_holdBarExpanded) {
      setState(() {
        _holdSpeed = nextSpeed;
        _holdBarExpanded = true;
      });
      _player.setRate(nextSpeed);
      _saveHoldSpeed(nextSpeed);
      _scheduleHoldShrink();
    }
  }

  void _stopHold2x() {
    _holdShrinkTimer?.cancel();
    if (!_isHold2x) return;
    setState(() {
      _isHold2x = false;
      _holdBarExpanded = true;
    });
    _player.setRate(_speed);
  }

  Future<void> _enterPip() async {
    try {
      await _nativeChannel.invokeMethod('enterPiP');
    } catch (_) {
      _flashHud('⚠️ PiP এই ডিভাইসে সাপোর্ট করছে না');
    }
  }

  Widget _buildVerticalMeter({
    required IconData icon,
    required double value,
    required Color accent,
  }) {
    final pct = (value * 100).round().clamp(0, 100);
    return Container(
      width: 44,
      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 8),
      decoration: BoxDecoration(
        color: const Color(0xC8101218),
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: Colors.white24),
        boxShadow: const [BoxShadow(color: Colors.black54, blurRadius: 12)],
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, color: accent, size: 20),
          const SizedBox(height: 10),
          SizedBox(
            height: 120,
            width: 7,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(99),
              child: Stack(
                alignment: Alignment.bottomCenter,
                children: [
                  Container(color: Colors.white24),
                  FractionallySizedBox(
                    heightFactor: value.clamp(0.0, 1.0),
                    widthFactor: 1.0,
                    child: Container(
                      decoration: BoxDecoration(
                        color: accent,
                        borderRadius: BorderRadius.circular(99),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 8),
          Text(
            '$pct%',
            style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w800),
          ),
        ],
      ),
    );
  }

  @override
  void dispose() {
    _hideTimer?.cancel();
    _hudTimer?.cancel();
    _gestureHudTimer?.cancel();
    _stallTimer?.cancel();
    _holdShrinkTimer?.cancel();
    _nativeChannel.invokeMethod('setPipEnabled', {'enabled': false}).catchError((_) {});
    _nativeChannel.setMethodCallHandler(null);
    _nativeChannel.invokeMethod('resetBrightness').catchError((_) {});
    for (final s in _subs) {
      s.cancel();
    }
    final pos = _player.state.position.inSeconds;
    if (pos > 5) widget.service.saveResume(_currentUrl, pos);
    _player.dispose();
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
    super.dispose();
  }

  void _showAudioSubSheet() {
    final audios = _player.state.tracks.audio.where((t) => t.id != 'no' && t.id != 'auto').toList();
    final subs = _player.state.tracks.subtitle;
    final curAudio = _player.state.track.audio;
    final curSub = _player.state.track.subtitle;

    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xFF16161E),
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(18))),
      builder: (_) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          padding: const EdgeInsets.all(16),
          children: [
            const Text('🔊 Audio Tracks (Dual Audio)', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 15)),
            const SizedBox(height: 8),
            if (audios.isEmpty)
              const ListTile(title: Text('Default Audio', style: TextStyle(color: Colors.white70)))
            else
              ...audios.asMap().entries.map((entry) {
                final t = entry.value;
                final label = _formatTrackName(t.language, t.title, 'Audio #${entry.key + 1}');
                final selected = t.id == curAudio.id;
                return ListTile(
                  dense: true,
                  leading: Icon(selected ? Icons.check_circle : Icons.audiotrack, color: selected ? const Color(0xFFEA883E) : Colors.white54),
                  title: Text(label, style: const TextStyle(color: Colors.white)),
                  onTap: () {
                    _player.setAudioTrack(t);
                    Navigator.pop(context);
                    _flashHud('🔊 $label');
                  },
                );
              }),
            const Divider(color: Colors.white12),
            const Text('💬 Subtitles', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 15)),
            const SizedBox(height: 6),
            ...subs.take(18).toList().asMap().entries.map((entry) {
              final s = entry.value;
              final label = s.id == 'no' ? 'Off' : _formatTrackName(s.language, s.title, 'Subtitle #${entry.key + 1}');
              final selected = s.id == curSub.id;
              return ListTile(
                dense: true,
                leading: Icon(selected ? Icons.check_circle : Icons.subtitles, color: selected ? const Color(0xFFEA883E) : Colors.white54),
                title: Text(label, style: const TextStyle(color: Colors.white)),
                onTap: () {
                  _player.setSubtitleTrack(s);
                  Navigator.pop(context);
                  _flashHud('💬 $label');
                },
              );
            }),
          ],
        ),
      ),
    );
  }

  void _showSpeedSheet() {
    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xFF16161E),
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(18))),
      builder: (_) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          padding: const EdgeInsets.all(16),
          children: [
            const Text('⚡ Playback Speed', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 15)),
            ...[0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.25, 2.5, 3.0].map((sp) => ListTile(
                  dense: true,
                  leading: Icon(_speed == sp ? Icons.check_circle : Icons.speed, color: _speed == sp ? const Color(0xFFEA883E) : Colors.white54),
                  title: Text(sp == 1.0 ? 'Normal (1x)' : '${sp}x', style: const TextStyle(color: Colors.white)),
                  onTap: () {
                    setState(() => _speed = sp);
                    _player.setRate(sp);
                    Navigator.pop(context);
                    _flashHud('⚡ ${sp}x');
                  },
                )),
          ],
        ),
      ),
    );
  }

  void _showEpisodesSheet() {
    showModalBottomSheet(
      context: context,
      backgroundColor: const Color(0xFF16161E),
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(18))),
      builder: (_) => StatefulBuilder(
        builder: (ctx, setSheet) => SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 6),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('📺 Episodes (${widget.episodes.length})', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 16)),
                    Row(
                      children: [
                        const Text('Autoplay next', style: TextStyle(color: Colors.white70, fontSize: 12)),
                        Switch(
                          value: _autoNext,
                          activeColor: const Color(0xFFE50914),
                          onChanged: (v) {
                            setState(() => _autoNext = v);
                            setSheet(() {});
                          },
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const Divider(color: Colors.white12, height: 1),
              Flexible(
                child: ListView.builder(
                  shrinkWrap: true,
                  itemCount: widget.episodes.length,
                  itemBuilder: (_, i) {
                    final ep = widget.episodes[i];
                    final active = i == _epIndex;
                    return ListTile(
                      leading: Icon(active ? Icons.play_circle_fill : Icons.movie_outlined, color: active ? const Color(0xFFEA883E) : Colors.white54),
                      title: Text(
                        '${i + 1}. ${ep.name.replaceAll(RegExp(r'\.[^.]+$'), '')}',
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(color: active ? const Color(0xFFEA883E) : Colors.white, fontSize: 13.5, fontWeight: active ? FontWeight.bold : FontWeight.normal),
                      ),
                      onTap: () {
                        Navigator.pop(context);
                        _playEpisode(i);
                      },
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final hasEpisodes = widget.episodes.length > 1;
    final hasNext = hasEpisodes && _epIndex >= 0 && _epIndex < widget.episodes.length - 1;
    final maxSec = _duration.inSeconds > 0 ? _duration.inSeconds.toDouble() : 1.0;
    final curSec = _position.inSeconds.toDouble().clamp(0.0, maxSec);
    final activeAudio = _activeAudioLabel();

    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(
        fit: StackFit.expand,
        children: [
          // 1. Native Hardware Video Surface (with crisp elevated subtitles above controls!)
          Video(
            controller: _controller,
            controls: NoVideoControls,
            fit: _fillScreen ? BoxFit.cover : BoxFit.contain,
            subtitleViewConfiguration: SubtitleViewConfiguration(
              style: const TextStyle(
                height: 1.35,
                fontSize: 18,
                fontWeight: FontWeight.w700,
                color: Colors.white,
                backgroundColor: Color(0xAA000000),
                shadows: [Shadow(color: Colors.black, blurRadius: 6)],
              ),
              textAlign: TextAlign.center,
              padding: EdgeInsets.fromLTRB(24, 0, 24, _showControls ? 96 : 24),
            ),
          ),

          // 2. Tap, Double-Tap, Hold-2x, Horizontal Seek & Vertical Swipe Gesture Layer
          if (_isLocked && !_inPip)
            GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () {
                setState(() => _showUnlockBtn = !_showUnlockBtn);
              },
            )
          else if (!_inPip)
            LayoutBuilder(
              builder: (_, constraints) {
                final h = constraints.maxHeight > 100 ? constraints.maxHeight : 400.0;
                final w = constraints.maxWidth > 100 ? constraints.maxWidth : 600.0;
                return GestureDetector(
                  behavior: HitTestBehavior.translucent,
                  onHorizontalDragStart: _onHorizontalDragStart,
                  onHorizontalDragUpdate: (d) => _onHorizontalDragUpdate(d, w),
                  onHorizontalDragEnd: _onHorizontalDragEnd,
                  onHorizontalDragCancel: () => setState(() => _isHorizontalSeeking = false),
                  onLongPressStart: _startHold2x,
                  onLongPressMoveUpdate: _updateHold2x,
                  onLongPressEnd: (_) => _stopHold2x(),
                  onLongPressCancel: _stopHold2x,
                  child: Row(
                    children: [
                      // Left side: Double-tap -10s + Vertical swipe -> Brightness (bar on RIGHT)
                      Expanded(
                        flex: 4,
                        child: GestureDetector(
                          behavior: HitTestBehavior.translucent,
                          onTap: _toggleControls,
                          onDoubleTap: () => _seekBy(-10),
                          onVerticalDragStart: _onLeftVerticalDragStart,
                          onVerticalDragUpdate: (d) => _onLeftVerticalDragUpdate(d, h),
                          onVerticalDragEnd: (_) => _scheduleGestureHudHide(),
                        ),
                      ),
                      // Center strip: Tap to toggle controls
                      Expanded(
                        flex: 2,
                        child: GestureDetector(
                          behavior: HitTestBehavior.translucent,
                          onTap: _toggleControls,
                        ),
                      ),
                      // Right side: Double-tap +10s + Vertical swipe -> Volume (bar on LEFT)
                      Expanded(
                        flex: 4,
                        child: GestureDetector(
                          behavior: HitTestBehavior.translucent,
                          onTap: _toggleControls,
                          onDoubleTap: () => _seekBy(10),
                          onVerticalDragStart: _onRightVerticalDragStart,
                          onVerticalDragUpdate: (d) => _onRightVerticalDragUpdate(d, h),
                          onVerticalDragEnd: (_) => _scheduleGestureHudHide(),
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),

          // 2lock. Floating Unlock Button when Screen is Locked
          if (_isLocked && _showUnlockBtn && !_inPip)
            Positioned(
              left: 22,
              top: 0,
              bottom: 0,
              child: Center(
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(99),
                  child: BackdropFilter(
                    filter: ImageFilter.blur(sigmaX: 10, sigmaY: 10),
                    child: Container(
                      decoration: BoxDecoration(
                        color: Colors.white.withOpacity(0.12),
                        shape: BoxShape.circle,
                        border: Border.all(color: Colors.white.withOpacity(0.35), width: 1.2),
                      ),
                      child: IconButton(
                        icon: const Icon(Icons.lock_rounded, color: Color(0xFFEA883E), size: 24),
                        tooltip: 'Unlock Controls',
                        onPressed: () {
                          setState(() {
                            _isLocked = false;
                            _showUnlockBtn = false;
                            _showControls = true;
                          });
                          _scheduleHide();
                          _flashHud('🔓 আনলক হয়েছে');
                        },
                      ),
                    ),
                  ),
                ),
              ),
            ),

          // 2a. Compact Liquid-Glass MX Hold-Slide Speed Pill (Auto-shrinks to tiny badge!)
          if (_isHold2x && !_inPip)
            Positioned(
              top: 18,
              left: 0,
              right: 0,
              child: Center(
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(99),
                  child: BackdropFilter(
                    filter: ImageFilter.blur(sigmaX: 10, sigmaY: 10),
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 220),
                      padding: _holdBarExpanded
                          ? const EdgeInsets.symmetric(horizontal: 14, vertical: 6)
                          : const EdgeInsets.symmetric(horizontal: 11, vertical: 4),
                      decoration: BoxDecoration(
                        color: Colors.white.withOpacity(0.08),
                        borderRadius: BorderRadius.circular(99),
                        border: Border.all(color: Colors.white.withOpacity(0.28), width: 1.0),
                      ),
                      child: _holdBarExpanded
                          ? Row(
                              mainAxisSize: MainAxisSize.min,
                              children: _holdSpeedStops.map((sp) {
                                final active = sp == _holdSpeed;
                                return Padding(
                                  padding: const EdgeInsets.symmetric(horizontal: 5),
                                  child: Text(
                                    '${sp}x',
                                    style: TextStyle(
                                      color: active ? const Color(0xFFEA883E) : Colors.white70,
                                      fontSize: active ? 13 : 10.5,
                                      fontWeight: active ? FontWeight.w900 : FontWeight.w600,
                                      shadows: const [Shadow(color: Colors.black87, blurRadius: 6)],
                                    ),
                                  ),
                                );
                              }).toList(),
                            )
                          : Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(Icons.fast_forward_rounded, color: Color(0xFFEA883E), size: 15),
                                const SizedBox(width: 4),
                                Text(
                                  '${_holdSpeed}x',
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontSize: 12,
                                    fontWeight: FontWeight.w900,
                                    shadows: [Shadow(color: Colors.black87, blurRadius: 6)],
                                  ),
                                ),
                              ],
                            ),
                    ),
                  ),
                ),
              ),
            ),

          // 2d. Horizontal Swipe Seek Preview Pill (Transparent Liquid Glass Vibe)
          if (_isHorizontalSeeking)
            Center(
              child: ClipRRect(
                borderRadius: BorderRadius.circular(24),
                child: BackdropFilter(
                  filter: ImageFilter.blur(sigmaX: 12, sigmaY: 12),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 14),
                    decoration: BoxDecoration(
                      color: Colors.white.withOpacity(0.08),
                      borderRadius: BorderRadius.circular(24),
                      border: Border.all(color: Colors.white.withOpacity(0.28), width: 1.2),
                      boxShadow: [
                        BoxShadow(color: Colors.black.withOpacity(0.22), blurRadius: 20),
                      ],
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              _seekDeltaSec >= 0 ? Icons.fast_forward_rounded : Icons.fast_rewind_rounded,
                              color: const Color(0xFFEA883E),
                              size: 26,
                              shadows: const [Shadow(color: Colors.black87, blurRadius: 8)],
                            ),
                            const SizedBox(width: 8),
                            Text(
                              _fmt(Duration(seconds: _seekPreviewSec.round())),
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 21,
                                fontWeight: FontWeight.w900,
                                shadows: [Shadow(color: Colors.black87, blurRadius: 10)],
                              ),
                            ),
                            const SizedBox(width: 8),
                            Text(
                              '(${_seekDeltaSec >= 0 ? '+' : '-'}${_seekDeltaSec.abs()}s)',
                              style: const TextStyle(
                                color: Color(0xFFEA883E),
                                fontSize: 14,
                                fontWeight: FontWeight.w800,
                                shadows: [Shadow(color: Colors.black87, blurRadius: 8)],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        SizedBox(
                          width: 190,
                          child: ClipRRect(
                            borderRadius: BorderRadius.circular(99),
                            child: LinearProgressIndicator(
                              value: _duration.inSeconds > 0 ? (_seekPreviewSec / _duration.inSeconds).clamp(0.0, 1.0) : 0.0,
                              minHeight: 4,
                              backgroundColor: Colors.white.withOpacity(0.22),
                              valueColor: const AlwaysStoppedAnimation<Color>(Color(0xFFEA883E)),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),

          // 2b. Vertical Volume Bar (shown on LEFT when swiping RIGHT side)
          if (_showVolumeBar)
            Positioned(
              left: 28,
              top: 0,
              bottom: 0,
              child: Center(
                child: _buildVerticalMeter(
                  icon: _volumeLevel <= 0.01
                      ? Icons.volume_off_rounded
                      : _volumeLevel < 0.5
                          ? Icons.volume_down_rounded
                          : Icons.volume_up_rounded,
                  value: _volumeLevel,
                  accent: const Color(0xFFEA883E),
                ),
              ),
            ),

          // 2c. Vertical Brightness Bar (shown on RIGHT when swiping LEFT side)
          if (_showBrightnessBar)
            Positioned(
              right: 28,
              top: 0,
              bottom: 0,
              child: Center(
                child: _buildVerticalMeter(
                  icon: _brightnessLevel < 0.35
                      ? Icons.brightness_low_rounded
                      : _brightnessLevel < 0.7
                          ? Icons.brightness_medium_rounded
                          : Icons.brightness_high_rounded,
                  value: _brightnessLevel,
                  accent: const Color(0xFFF5C451),
                ),
              ),
            ),

          // 3. Buffering Spinner
          if (_isBuffering)
            const Center(child: CircularProgressIndicator(color: Color(0xFFEA883E))),

          // 4. Minimal Top HUD (Skip / Audio / Speed)
          if (_hudText != null)
            Positioned(
              top: 44,
              left: 0,
              right: 0,
              child: Center(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 7),
                  decoration: BoxDecoration(color: Colors.black87, borderRadius: BorderRadius.circular(99), border: Border.all(color: Colors.white24)),
                  child: Text(_hudText!, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 13.5)),
                ),
              ),
            ),

          // 5. Netflix-Style Full Overlay Controls (Works identically in Portrait & Fullscreen Landscape!)
          if (_showControls && !_isLocked && !_inPip)
            SafeArea(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  // Top Bar
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                    decoration: const BoxDecoration(
                      gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xCC000000), Colors.transparent]),
                    ),
                    child: Row(
                      children: [
                        IconButton(
                          icon: const Icon(Icons.arrow_back, color: Colors.white, size: 26),
                          onPressed: () => Navigator.pop(context),
                        ),
                        Expanded(
                          child: Text(
                            _currentTitle,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w700),
                          ),
                        ),
                        GestureDetector(
                          onTap: _showQualitySheet,
                          child: Container(
                            margin: const EdgeInsets.only(right: 6),
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(
                              color: const Color(0xFFEA883E).withOpacity(0.2),
                              borderRadius: BorderRadius.circular(6),
                              border: Border.all(color: const Color(0xFFEA883E).withOpacity(0.75)),
                            ),
                            child: Text(_videoQualityLabel(), style: const TextStyle(color: Color(0xFFEA883E), fontSize: 11.5, fontWeight: FontWeight.w800)),
                          ),
                        ),
                        if (activeAudio.isNotEmpty)
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(color: Colors.black54, borderRadius: BorderRadius.circular(6), border: Border.all(color: Colors.white24)),
                            child: Text('🔊 $activeAudio', style: const TextStyle(color: Colors.white70, fontSize: 11.5, fontWeight: FontWeight.w600)),
                          ),
                        AnimatedBuilder(
                          animation: DownloadManager.instance,
                          builder: (_, __) {
                            final dlTask = DownloadManager.instance.findTask(_currentUrl, _currentTitle);
                            final isDone = dlTask?.status == 'completed';
                            final isDl = dlTask?.status == 'downloading';
                            final isPaused = dlTask?.status == 'paused';
                            return IconButton(
                              tooltip: isDone
                                  ? 'Downloaded'
                                  : isDl
                                      ? 'Pause Download'
                                      : isPaused
                                          ? 'Resume Download'
                                          : 'Download',
                              icon: isDl
                                  ? SizedBox(
                                      width: 24,
                                      height: 24,
                                      child: Stack(
                                        alignment: Alignment.center,
                                        children: [
                                          CircularProgressIndicator(value: dlTask!.progress > 0 ? dlTask.progress : null, strokeWidth: 2.2, color: const Color(0xFFEA883E)),
                                          const Icon(Icons.pause_rounded, color: Colors.white, size: 13),
                                        ],
                                      ),
                                    )
                                  : Icon(
                                      isDone
                                          ? Icons.download_done_rounded
                                          : isPaused
                                              ? Icons.play_arrow_rounded
                                              : Icons.download_rounded,
                                      color: isDone
                                          ? Colors.greenAccent
                                          : isPaused
                                              ? const Color(0xFFEA883E)
                                              : Colors.white,
                                      size: 24,
                                    ),
                              onPressed: () async {
                                if (isDone) {
                                  _flashHud('✅ ইতিমধ্যেই ডাউনলোড করা আছে');
                                  return;
                                }
                                if (isDl) {
                                  DownloadManager.instance.pauseDownload(dlTask!.id);
                                  _flashHud('⏸ ডাউনলোড পজ হয়েছে (${dlTask.percent}%)');
                                  return;
                                }
                                if (isPaused) {
                                  DownloadManager.instance.retryDownload(dlTask!.id);
                                  _flashHud('▶ ডাউনলোড রিজিউম হয়েছে (${dlTask.percent}%)');
                                  return;
                                }
                                await DownloadManager.instance.startDownload(videoUrl: _currentUrl, title: _currentTitle);
                                _flashHud('⬇️ ডাউনলোড শুরু হয়েছে! (পজ করতে আবার ট্যাপ করুন)');
                              },
                            );
                          },
                        ),
                      ],
                    ),
                  ),

                  // Center Play / Pause / ±10s
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      IconButton(
                        iconSize: 36,
                        color: Colors.white,
                        icon: const Icon(Icons.replay_10),
                        onPressed: () => _seekBy(-10),
                      ),
                      const SizedBox(width: 28),
                      Container(
                        decoration: const BoxDecoration(color: Color(0xCC000000), shape: BoxShape.circle),
                        child: IconButton(
                          iconSize: 46,
                          color: Colors.white,
                          icon: Icon(_isPlaying ? Icons.pause : Icons.play_arrow),
                          onPressed: () {
                            _player.playOrPause();
                            _scheduleHide();
                          },
                        ),
                      ),
                      const SizedBox(width: 28),
                      IconButton(
                        iconSize: 36,
                        color: Colors.white,
                        icon: const Icon(Icons.forward_10),
                        onPressed: () => _seekBy(10),
                      ),
                    ],
                  ),

                  // Bottom Netflix Seek Bar + Action Icons
                  Container(
                    padding: const EdgeInsets.fromLTRB(14, 18, 14, 8),
                    decoration: const BoxDecoration(
                      gradient: LinearGradient(begin: Alignment.bottomCenter, end: Alignment.topCenter, colors: [Color(0xE6000000), Colors.transparent]),
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Row(
                          children: [
                            Text(_fmt(_position), style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w600)),
                            Expanded(
                              child: Padding(
                                padding: const EdgeInsets.symmetric(horizontal: 10),
                                child: LayoutBuilder(
                                  builder: (_, barBox) {
                                    final totalW = barBox.maxWidth;
                                    final playedFrac = maxSec > 0 ? (curSec / maxSec).clamp(0.0, 1.0) : 0.0;
                                    final bufFrac = _duration.inSeconds > 0
                                        ? (_buffered.inSeconds / _duration.inSeconds).clamp(playedFrac, 1.0)
                                        : playedFrac;
                                    return GestureDetector(
                                      behavior: HitTestBehavior.opaque,
                                      onTapDown: (d) {
                                        final frac = (d.localPosition.dx / totalW).clamp(0.0, 1.0);
                                        _player.seek(Duration(seconds: (frac * maxSec).round()));
                                        _scheduleHide();
                                      },
                                      onHorizontalDragUpdate: (d) {
                                        final frac = (d.localPosition.dx / totalW).clamp(0.0, 1.0);
                                        _player.seek(Duration(seconds: (frac * maxSec).round()));
                                        _scheduleHide();
                                      },
                                      child: SizedBox(
                                        height: 28,
                                        child: Stack(
                                          alignment: Alignment.centerLeft,
                                          children: [
                                            // 1) Unloaded background track (dark translucent)
                                            Container(
                                              width: totalW,
                                              height: 3.5,
                                              decoration: BoxDecoration(
                                                color: Colors.white24,
                                                borderRadius: BorderRadius.circular(99),
                                              ),
                                            ),
                                            // 2) Loaded/Buffered track (off-white/grey extending AHEAD of red bar!)
                                            Container(
                                              width: totalW * bufFrac,
                                              height: 3.5,
                                              decoration: BoxDecoration(
                                                color: Colors.white60,
                                                borderRadius: BorderRadius.circular(99),
                                              ),
                                            ),
                                            // 3) Played track (solid YouTube red from exact left edge 0!)
                                            Container(
                                              width: totalW * playedFrac,
                                              height: 3.5,
                                              decoration: BoxDecoration(
                                                color: const Color(0xFFE50914),
                                                borderRadius: BorderRadius.circular(99),
                                              ),
                                            ),
                                            // 4) Red thumb dot aligned to exact playedFrac
                                            Positioned(
                                              left: (totalW * playedFrac - 6.5).clamp(0.0, (totalW - 13.0).clamp(0.0, totalW)),
                                              child: Container(
                                                width: 13,
                                                height: 13,
                                                decoration: const BoxDecoration(
                                                  color: Color(0xFFE50914),
                                                  shape: BoxShape.circle,
                                                ),
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    );
                                  },
                                ),
                              ),
                            ),
                            Text(_fmt(_duration), style: const TextStyle(color: Colors.white70, fontSize: 12)),
                          ],
                        ),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Row(
                              children: [
                                _actionBtn(Icons.hd_outlined, _videoQualityLabel(), _showQualitySheet),
                                _actionBtn(Icons.subtitles, 'Audio/Sub', _showAudioSubSheet),
                                _actionBtn(Icons.speed, '${_speed}x', _showSpeedSheet),
                                if (hasEpisodes) _actionBtn(Icons.playlist_play, 'Episodes', _showEpisodesSheet),
                                if (hasNext) _actionBtn(Icons.skip_next, 'Next', () => _playEpisode(_epIndex + 1)),
                              ],
                            ),
                            Row(
                              children: [
                                IconButton(
                                  icon: const Icon(Icons.lock_open_rounded, color: Colors.white, size: 22),
                                  tooltip: 'Lock Controls',
                                  onPressed: () {
                                    setState(() {
                                      _isLocked = true;
                                      _showUnlockBtn = true;
                                      _showControls = false;
                                    });
                                    _flashHud('🔒 স্ক্রিন লক হয়েছে');
                                  },
                                ),
                                IconButton(
                                  icon: const Icon(Icons.picture_in_picture_alt_rounded, color: Colors.white, size: 22),
                                  tooltip: 'Floating Mini Player (PiP)',
                                  onPressed: _enterPip,
                                ),
                                IconButton(
                                  icon: Icon(_fillScreen ? Icons.fit_screen : Icons.aspect_ratio, color: Colors.white, size: 22),
                                  tooltip: 'Zoom / Fit',
                                  onPressed: () {
                                    setState(() => _fillScreen = !_fillScreen);
                                    _flashHud(_fillScreen ? 'Fill Screen' : 'Fit Screen');
                                    _scheduleHide();
                                  },
                                ),
                                IconButton(
                                  icon: const Icon(Icons.screen_rotation, color: Colors.white, size: 22),
                                  tooltip: 'Rotate',
                                  onPressed: _toggleOrientation,
                                ),
                              ],
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  Widget _actionBtn(IconData icon, String label, VoidCallback onTap) {
    return TextButton.icon(
      style: TextButton.styleFrom(foregroundColor: Colors.white, padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4)),
      onPressed: () {
        _scheduleHide();
        onTap();
      },
      icon: Icon(icon, size: 20),
      label: Text(label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
    );
  }
}
