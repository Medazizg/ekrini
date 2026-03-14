import { useEffect, useRef, useState } from "react";
import { useRouter } from "expo-router";
import {
  View,
  Text,
  Image,
  ImageBackground,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Animated,
  Platform,
  StatusBar,
  StyleSheet,
} from "react-native";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import { Language } from "@/src/config/i18n";
import { wp, hp, rs } from "@/src/utils/responsive";

const DURATION = 10000;

const LANGUAGES: { code: Language; label: string; flag: string }[] = [
  { code: "en", label: "English", flag: "🇬🇧" },
  { code: "fr", label: "Français", flag: "🇫🇷" },
  { code: "ar", label: "العربية", flag: "🇹🇳" },
];

export default function Index() {
  const router = useRouter();
  const { language, setLanguage } = useLanguage();
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const progressAnim = useRef(new Animated.Value(0)).current;
  const dropdownAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: DURATION,
      delay: 300,
      useNativeDriver: false,
    }).start();

    const timeout = setTimeout(() => {
      router.replace("/(auth)/role-selection" as any);
    }, DURATION);

    return () => clearTimeout(timeout);
  }, [progressAnim, router]);

  useEffect(() => {
    Animated.timing(dropdownAnim, {
      toValue: dropdownOpen ? 1 : 0,
      duration: 180,
      useNativeDriver: false,
    }).start();
  }, [dropdownOpen, dropdownAnim]);

  const handleSelectLanguage = (code: Language) => {
    setLanguage(code);
    setDropdownOpen(false);
  };

  const progressBarWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, wp(65)],
  });

  const currentLang = LANGUAGES.find((l) => l.code === language) ?? LANGUAGES[0];

  const dropdownTranslateY = dropdownAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-8, 0],
  });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      {/* Full-screen background image */}
      <ImageBackground
        source={require("../assets/images/home.png")}
        style={styles.bgImage}
        resizeMode="cover"
      >
        {/* Dark overlay for contrast */}
        <View style={styles.overlay} />

        {/* Dismiss dropdown on outside tap */}
        {dropdownOpen && (
          <TouchableWithoutFeedback onPress={() => setDropdownOpen(false)}>
            <View style={StyleSheet.absoluteFillObject} />
          </TouchableWithoutFeedback>
        )}

        {/* Language Button — top right */}
        <View style={styles.langArea}>
          <TouchableOpacity
            style={styles.langBtnInner}
            onPress={() => setDropdownOpen((v) => !v)}
            activeOpacity={0.8}
          >
            <Text style={styles.langGlobe}>🌐</Text>
            <Text style={styles.langBtnText}>{currentLang.code.toUpperCase()}</Text>
          </TouchableOpacity>

          {dropdownOpen && (
            <Animated.View
              style={[
                styles.dropdown,
                {
                  opacity: dropdownAnim,
                  transform: [{ translateY: dropdownTranslateY }],
                },
              ]}
            >
              {LANGUAGES.map((lang, index) => (
                <TouchableOpacity
                  key={lang.code}
                  style={[
                    styles.dropdownItem,
                    lang.code === language && styles.dropdownItemActive,
                    index < LANGUAGES.length - 1 && styles.dropdownItemBorder,
                  ]}
                  onPress={() => handleSelectLanguage(lang.code)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.dropdownFlag}>{lang.flag}</Text>
                  <Text
                    style={[
                      styles.dropdownLabel,
                      lang.code === language && styles.dropdownLabelActive,
                    ]}
                  >
                    {lang.label}
                  </Text>
                  {lang.code === language && (
                    <Text style={styles.dropdownCheck}>✓</Text>
                  )}
                </TouchableOpacity>
              ))}
            </Animated.View>
          )}
        </View>
      </ImageBackground>

      {/* Bottom white card */}
      <View style={styles.card}>
        <Image
          source={require("../assets/images/logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />

        {/* Progress bar */}
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressFill, { width: progressBarWidth }]} />
        </View>

        <Text style={styles.loadingText}>
          {language === "ar"
            ? "جارٍ تهيئة التجربة..."
            : language === "fr"
            ? "Initialisation en cours..."
            : "Securely initializing experience..."}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },

  bgImage: {
    flex: 1,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.18)",
  },

  langArea: {
    position: "absolute",
    top: Platform.OS === "ios" ? hp(7) : hp(5.5),
    right: wp(5),
    alignItems: "flex-end",
    zIndex: 100,
  },
  langBtnInner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.22)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.4)",
    borderRadius: 20,
    paddingHorizontal: wp(3.5),
    paddingVertical: hp(0.8),
    gap: 5,
  },
  langGlobe: { fontSize: rs(13) },
  langBtnText: {
    color: "#fff",
    fontSize: rs(13),
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  dropdown: {
    marginTop: 8,
    backgroundColor: "#ffffff",
    borderRadius: 14,
    overflow: "hidden",
    minWidth: wp(42),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 12,
  },
  dropdownItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: hp(1.4),
    paddingHorizontal: wp(4),
    gap: 10,
  },
  dropdownItemActive: { backgroundColor: "#EFF4FF" },
  dropdownItemBorder: { borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
  dropdownFlag:  { fontSize: rs(18) },
  dropdownLabel: { flex: 1, fontSize: rs(14), color: "#374151", fontWeight: "500" },
  dropdownLabelActive: { color: "#2D6CDF", fontWeight: "700" },
  dropdownCheck: { color: "#2D6CDF", fontSize: rs(14), fontWeight: "700" },

  card: {
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    paddingTop: hp(3),
    paddingBottom: hp(4),
    paddingHorizontal: wp(8),
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 10,
  },
  logo: {
    width: 283,
    height: 195,
    marginBottom: hp(2),
  },
  progressTrack: {
    width: wp(65),
    height: 6,
    backgroundColor: "#BFDBFE",
    borderRadius: 3,
    overflow: "hidden",
    marginBottom: hp(1.2),
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#2D6CDF",
    borderRadius: 3,
  },
  loadingText: {
    color: "#9CA3AF",
    fontSize: rs(12),
    letterSpacing: 0.2,
  },
});
