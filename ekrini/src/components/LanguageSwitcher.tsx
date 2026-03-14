import { View, Text, Pressable, StyleSheet, Dimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import { Language } from "@/src/config/i18n";

const { width: W } = Dimensions.get("window");
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));

const GRAD_START = "#38BDF8";
const GRAD_END   = "#6366F1";

const LANGS: { code: Language; label: string; flag: string }[] = [
  { code: "en", label: "English",  flag: "🇬🇧" },
  { code: "fr", label: "Français", flag: "🇫🇷" },
  { code: "ar", label: "العربية",  flag: "🇹🇳" },
];

export default function LanguageSwitcher() {
  const { language, setLanguage } = useLanguage();

  return (
    <View style={S.row}>
      {LANGS.map((lang, idx) => {
        const active = lang.code === language;
        return (
          <Pressable
            key={lang.code}
            onPress={() => setLanguage(lang.code)}
            style={[
              S.btn,
              idx === 0 && S.btnFirst,
              idx === LANGS.length - 1 && S.btnLast,
            ]}
          >
            {active ? (
              <LinearGradient
                colors={[GRAD_START, GRAD_END]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFillObject}
              />
            ) : null}
            <Text style={S.flag}>{lang.flag}</Text>
            <Text style={[S.label, active && S.labelActive]}>
              {lang.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const S = StyleSheet.create({
  row: {
    flexDirection: "row",
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F3F4F6",
  },

  btn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: rs(12),
    paddingHorizontal: rs(4),
    gap: rs(4),
    overflow: "hidden",
    borderRightWidth: 1,
    borderRightColor: "#E5E7EB",
  },
  btnFirst: {},
  btnLast: {
    borderRightWidth: 0,
  },

  flag: {
    fontSize: rs(20),
    lineHeight: rs(26),
  },
  label: {
    fontSize: rs(11),
    fontWeight: "600",
    color: "#6B7280",
    textAlign: "center",
  },
  labelActive: {
    color: "#fff",
    fontWeight: "800",
  },
});
