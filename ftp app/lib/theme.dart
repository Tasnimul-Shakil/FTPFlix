import 'package:flutter/material.dart';

enum AppThemeMode { dark, light, neon }

class AppColors {
  final Color bg;
  final Color elev;
  final Color card;
  final Color border;
  final Color text;
  final Color muted;
  final Color accent;
  final Color accentText;
  final Color secondaryGlow;
  final bool isNeon;
  final bool isLight;

  const AppColors({
    required this.bg,
    required this.elev,
    required this.card,
    required this.border,
    required this.text,
    required this.muted,
    required this.accent,
    required this.accentText,
    required this.secondaryGlow,
    this.isNeon = false,
    this.isLight = false,
  });

  static AppColors of(AppThemeMode mode) {
    switch (mode) {
      case AppThemeMode.light:
        return const AppColors(
          bg: Color(0xFFEDEAE3),
          elev: Color(0xFFDFD9CF),
          card: Color(0xFFF6F4EF),
          border: Color(0x221C1917),
          text: Color(0xFF1C1917),
          muted: Color(0xFF5C574F),
          accent: Color(0xFFB84A16),
          accentText: Colors.white,
          secondaryGlow: Color(0xFFB84A16),
          isLight: true,
        );
      case AppThemeMode.neon:
        return const AppColors(
          bg: Color(0xFF070512),
          elev: Color(0xFF0B071B),
          card: Color(0xFF110C26),
          border: Color(0x441EE3FF),
          text: Color(0xFFF3F7FF),
          muted: Color(0xFFA199BD),
          accent: Color(0xFF1EE3FF),
          accentText: Color(0xFF070512),
          secondaryGlow: Color(0xFFFF2EB9),
          isNeon: true,
        );
      case AppThemeMode.dark:
        return const AppColors(
          bg: Color(0xFF0F1014),
          elev: Color(0xFF15161B),
          card: Color(0xFF1A1B22),
          border: Color(0x18FFFFFF),
          text: Color(0xFFF4F4F6),
          muted: Color(0xFF9CA0AB),
          accent: Color(0xFFEA883E),
          accentText: Color(0xFF121113),
          secondaryGlow: Color(0xFFEA883E),
        );
    }
  }
}

String tr(String lang, String key) {
  final isEn = lang == 'en';
  const bn = {
    'home': 'হোম',
    'search': 'সার্চ',
    'categories': 'ক্যাটাগরি',
    'library': 'লাইব্রেরি',
    'recent': '🕒 সম্প্রতি দেখা',
    'movies': '🎬 মুভি কালেকশন',
    'indian': '🇮🇳 ইন্ডিয়ান ও বাংলা মুভি',
    'series': '📺 টিভি ও ওয়েব সিরিজ',
    'anime': '🎌 অ্যানিমে ও কার্টুন',
    'watchNow': 'এখনই দেখুন',
    'searchHint': 'মুভি, টিভি সিরিজ বা অ্যানিমে খুঁজুন...',
    'sync': 'লাইব্রেরি সিঙ্ক করুন',
    'favorites': '❤️ পছন্দের তালিকা',
    'history': '🕒 সম্প্রতি দেখা',
    'servers': '🌐 সার্ভার ম্যানেজার',
    'addServer': 'নতুন সার্ভার যুক্ত করুন',
    'loading': 'লোড হচ্ছে...',
    'empty': 'কিছু পাওয়া যায়নি',
  };
  const en = {
    'home': 'Home',
    'search': 'Search',
    'categories': 'Categories',
    'library': 'Library',
    'recent': '🕒 Recently Watched',
    'movies': '🎬 Trending Movies',
    'indian': '🇮🇳 Indian & Bangla Movies',
    'series': '📺 TV & WEB Series',
    'anime': '🎌 Anime & Cartoon',
    'watchNow': 'Watch Now',
    'searchHint': 'Search movies, TV series, anime...',
    'sync': 'Sync Library',
    'favorites': '❤️ Favorites',
    'history': '🕒 Watch History',
    'servers': '🌐 Manage Servers',
    'addServer': 'Add New Server',
    'loading': 'Loading...',
    'empty': 'Nothing found',
  };
  return (isEn ? en[key] : bn[key]) ?? key;
}
