import { useEffect, useRef, useState } from "react";
import { View, Text, Animated, TouchableOpacity, Image, StatusBar } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useAuth } from "@/src/features/auth/AuthContext";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import { Language } from "@/src/config/i18n";

const LANGUAGES: { code: Language; label: string; short: string }[] = [
  { code: "en", label: "English", short: "EN" },
  { code: "fr", label: "Français", short: "FR" },
  { code: "ar", label: "العربية", short: "AR" },
];

export default function SplashScreen() {
  const router = useRouter();
  const { session, loading } = useAuth();
  const { language, setLanguage } = useLanguage();
  const [selectedLang, setSelectedLang] = useState<Language>(language);
  const [showPicker, setShowPicker] = useState(false);
  const progressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: 2200,
      useNativeDriver: false,
    }).start();
  }, [progressAnim]);

  const handleContinue = () => {
    setLanguage(selectedLang);
    router.replace(
      !loading && session ? "/(client)/home" as any : "/(auth)/role-selection" as any
    );
  };

  const current = LANGUAGES.find((l) => l.code === selectedLang)!;

  return (
    <View className="flex-1 bg-primary">
      <StatusBar barStyle="light-content" backgroundColor="#2D6CDF" />

      {/* Top section — language button */}
      <SafeAreaView edges={["top"]} className="px-5">
        <View className="flex-row justify-end pt-2">
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setShowPicker((v) => !v)}
            className="flex-row items-center gap-1 border border-white/40 rounded-full px-3 py-1.5 bg-white/20"
          >
            <Text className="text-white text-xs">🌐</Text>
            <Text className="text-white font-semibold text-sm">{current.short}</Text>
          </TouchableOpacity>

          {showPicker && (
            <View className="absolute top-12 right-0 bg-white rounded-xl overflow-hidden z-50 w-36 border border-gray-100">
              {LANGUAGES.map((lang, i) => (
                <TouchableOpacity
                  key={lang.code}
                  activeOpacity={0.7}
                  onPress={() => { setSelectedLang(lang.code); setShowPicker(false); }}
                  className={`px-4 py-3 flex-row items-center gap-2 ${
                    selectedLang === lang.code ? "bg-blue-50" : "bg-white"
                  } ${i < LANGUAGES.length - 1 ? "border-b border-gray-100" : ""}`}
                >
                  {selectedLang === lang.code && (
                    <Text className="text-primary text-xs font-bold">✓</Text>
                  )}
                  <Text className={`text-sm ${selectedLang === lang.code ? "text-primary font-bold" : "text-gray-700 font-medium"}`}>
                    {lang.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      </SafeAreaView>

      {/* Spacer */}
      <View className="flex-1" />

      {/* Bottom white card */}
      <View className="bg-white rounded-t-[40px] px-8 pt-9 pb-12 items-center">
        <Image
          source={require("../../assets/images/logo.png")}
          style={{ width: 220, height: 140 }}
          resizeMode="contain"
          className="mb-6"
        />

        {/* Progress bar */}
        <View className="w-full h-1 bg-gray-200 rounded-full overflow-hidden mb-2.5">
          <Animated.View
            className="h-full bg-primary rounded-full"
            style={{
              width: progressAnim.interpolate({
                inputRange: [0, 1],
                outputRange: ["0%", "100%"],
              }),
            }}
          />
        </View>

        <Text className="text-gray-400 text-xs mb-7">
          {selectedLang === "ar"
            ? "جارٍ تهيئة التجربة بأمان..."
            : selectedLang === "fr"
            ? "Initialisation sécurisée..."
            : "Securely initializing experience..."}
        </Text>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleContinue}
          className="bg-primary w-full py-4 rounded-2xl items-center"
        >
          <Text className="text-white font-bold text-base">
            {selectedLang === "ar" ? "متابعة" : selectedLang === "fr" ? "Continuer" : "Continue"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
