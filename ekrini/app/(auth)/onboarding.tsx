import { useState, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
} from "react-native";
import { useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import { screenWidth, rs, hp, wp, isTablet } from "@/src/utils/responsive";

export default function OnboardingScreen() {
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const [currentSlide, setCurrentSlide] = useState(0);
  const { t, isRTL } = useLanguage();

  const slides = [
    { id: 1, title: t("onboarding_title_1"), description: t("onboarding_desc_1"), icon: "home-search" as const },
    { id: 2, title: t("onboarding_title_2"), description: t("onboarding_desc_2"), icon: "home-plus" as const },
    { id: 3, title: t("onboarding_title_3"), description: t("onboarding_desc_3"), icon: "shield-check" as const },
  ];

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const slideIndex = Math.round(event.nativeEvent.contentOffset.x / screenWidth);
    setCurrentSlide(slideIndex);
  };

  const goToNextSlide = () => {
    if (currentSlide < slides.length - 1) {
      scrollRef.current?.scrollTo({ x: screenWidth * (currentSlide + 1), animated: true });
    }
  };

  return (
    <View className="flex-1 bg-white">
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        {slides.map((slide) => (
          <View key={slide.id} style={styles.slide}>
            <View style={styles.iconCircle}>
              <MaterialCommunityIcons name={slide.icon} size={rs(isTablet ? 90 : 72)} color="white" />
            </View>
            <Text style={styles.slideTitle}>{slide.title}</Text>
            <Text style={styles.slideDesc}>{slide.description}</Text>
          </View>
        ))}
      </ScrollView>

      {/* Pagination Dots */}
      <View className="flex-row justify-center" style={{ marginBottom: hp(3) }}>
        {slides.map((_, index) => (
          <View
            key={index}
            style={[
              styles.dot,
              index === currentSlide ? styles.dotActive : styles.dotInactive,
            ]}
          />
        ))}
      </View>

      {/* Navigation Buttons */}
      <View style={styles.navArea}>
        {currentSlide === slides.length - 1 ? (
          <TouchableOpacity
            onPress={() => router.push("/(auth)/role-selection" as any)}
            className="bg-primary rounded-xl"
            style={styles.btn}
          >
            <Text style={styles.btnText}>{t("get_started")}</Text>
          </TouchableOpacity>
        ) : (
          <View style={[styles.navRow, isRTL && { flexDirection: "row-reverse" }]}>
            <TouchableOpacity
              onPress={() => router.push("/(auth)/role-selection" as any)}
              style={styles.skipBtn}
            >
              <Text style={styles.skipText}>{t("skip")}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={goToNextSlide} className="bg-primary rounded-xl" style={styles.nextBtn}>
              <Text style={styles.btnText}>{t("next")}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slide: {
    width: screenWidth,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: wp(isTablet ? 20 : 8),
  },
  iconCircle: {
    backgroundColor: "#2D6CDF",
    borderRadius: 999,
    padding: wp(isTablet ? 7 : 10),
    marginBottom: hp(4),
  },
  slideTitle: {
    fontSize: rs(isTablet ? 28 : 26),
    fontWeight: "700",
    color: "#1F2937",
    textAlign: "center",
    marginBottom: hp(2),
  },
  slideDesc: {
    fontSize: rs(16),
    color: "#6B7280",
    textAlign: "center",
    lineHeight: rs(16) * 1.6,
  },
  dot: {
    height: 8,
    borderRadius: 4,
    marginHorizontal: 4,
  },
  dotActive: {
    width: wp(5),
    backgroundColor: "#2D6CDF",
  },
  dotInactive: {
    width: 8,
    backgroundColor: "#D1D5DB",
  },
  navArea: {
    paddingHorizontal: wp(isTablet ? 20 : 8),
    paddingBottom: hp(5),
  },
  btn: {
    paddingVertical: hp(1.8),
    alignItems: "center",
  },
  btnText: {
    color: "#ffffff",
    fontSize: rs(16),
    fontWeight: "700",
  },
  navRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  skipBtn: {
    paddingVertical: hp(1.8),
    paddingHorizontal: wp(6),
  },
  skipText: {
    color: "#9CA3AF",
    fontSize: rs(16),
  },
  nextBtn: {
    paddingVertical: hp(1.8),
    paddingHorizontal: wp(8),
  },
});
