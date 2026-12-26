# Motion recovery, candidate v0.1.13
Original v0.1.11 APK restored separately, exact compiled payload, manifest versionCode 15 to allow an in-place install. This candidate combines reconstructed v0.1.12 UI/features with reconstructed motion implementation using original bytecode evidence, not the original v0.1.11 TypeScript. No claim that all original UI or logic was restored to source.
- 12 motion tokens, 96 numeric values exact; module 720 reference JSON.
- Original MotionSurface native spring configuration and cubic exit, MotionPresence retention, glyph/mark spring, 180ms/8dp TabPager fade and lift, segment spring, directional route transition, modal root slide/fade with nested retained layer, panel and keypad motion.
- Reduced-motion preference honored. Back handlers gated during retained routes. Root tab swipe remains disabled; no new visual redesign.
- TypeScript check, 26 mobile tests, 3 viewport web smoke, focused real browser motion samples and reduced-motion probe passed.
- Native Android FPS, IME and gestures still require on-device review.
Original APK HBC reference/pseudocode separately archived. Source backup v0.1.12 kept unchanged.
