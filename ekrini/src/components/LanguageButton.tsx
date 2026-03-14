import { useState, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Animated,
  Platform,
  StyleSheet,
} from "react-native";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import { Language } from "@/src/config/i18n";
import { wp, hp, rs } from "@/src/utils/responsive";

const LANGUAGES: { code: Language; label: string; flag: string }[] = [
  { code: "en", label: "English", flag: "🇬🇧" },
  { code: "fr", label: "Français", flag: "🇫🇷" },
  { code: "ar", label: "العربية", flag: "🇹🇳" },
];

type Props = {
  /** "light" = white text on dark bg (splash), "dark" = dark text on light bg (auth screens) */
  variant?: "light" | "dark";
  top?: number;
  right?: number;
};

export default function LanguageButton({ variant = "dark", top, right }: Props) {
  const { language, setLanguage } = useLanguage();
  const [open, setOpen] = useState(false);
  const anim = useRef(new Animated.Value(0)).current;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    Animated.timing(anim, {
      toValue: next ? 1 : 0,
      duration: 180,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  };

  const select = (code: Language) => {
    setLanguage(code);
    setOpen(false);
    Animated.timing(anim, { toValue: 0, duration: 120, useNativeDriver: Platform.OS !== "web" }).start();
  };

  const isLight = variant === "light";
  const current = LANGUAGES.find((l) => l.code === language) ?? LANGUAGES[0];

  const btnBg = isLight ? "rgba(255,255,255,0.18)" : "#ffffff";
  const btnBorder = isLight ? "rgba(255,255,255,0.55)" : "#E5E7EB";
  const textColor = isLight ? "#ffffff" : "#374151";
  const chevronColor = isLight ? "rgba(255,255,255,0.8)" : "#9CA3AF";

  const topPos = top ?? (Platform.OS === "ios" ? hp(7) : hp(5.5));
  const rightPos = right ?? wp(5);

  const dropTranslate = anim.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] });

  return (
    <>
      {open && (
        <TouchableWithoutFeedback onPress={() => setOpen(false)}>
          <View style={StyleSheet.absoluteFillObject} />
        </TouchableWithoutFeedback>
      )}

      <View style={[styles.wrapper, { top: topPos, right: rightPos }]}>
        <TouchableOpacity
          onPress={toggle}
          activeOpacity={0.8}
          style={[styles.btn, { backgroundColor: btnBg, borderColor: btnBorder }]}
        >
          <Text style={[styles.btnText, { color: textColor }]}>
            {current.flag}  {current.code.toUpperCase()}
          </Text>
          <Text style={[styles.chevron, { color: chevronColor }]}>{open ? "▲" : "▼"}</Text>
        </TouchableOpacity>

        {open && (
          <Animated.View style={[styles.dropdown, { opacity: anim, transform: [{ translateY: dropTranslate }] }]}>
            {LANGUAGES.map((lang, i) => (
              <TouchableOpacity
                key={lang.code}
                onPress={() => select(lang.code)}
                activeOpacity={0.7}
                style={[
                  styles.item,
                  lang.code === language && styles.itemActive,
                  i < LANGUAGES.length - 1 && styles.itemBorder,
                ]}
              >
                <Text style={styles.itemFlag}>{lang.flag}</Text>
                <Text style={[styles.itemLabel, lang.code === language && styles.itemLabelActive]}>
                  {lang.label}
                </Text>
                {lang.code === language && <Text style={styles.check}>✓</Text>}
              </TouchableOpacity>
            ))}
          </Animated.View>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    alignItems: "flex-end",
    zIndex: 200,
  },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: wp(3.5),
    paddingVertical: hp(0.85),
    gap: 5,
  },
  btnText: {
    fontSize: rs(13),
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  chevron: {
    fontSize: rs(9),
  },
  dropdown: {
    marginTop: 6,
    backgroundColor: "#ffffff",
    borderRadius: 14,
    overflow: "hidden",
    minWidth: wp(42),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 12,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: hp(1.4),
    paddingHorizontal: wp(4),
    gap: 10,
  },
  itemActive: { backgroundColor: "#EFF4FF" },
  itemBorder: { borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
  itemFlag: { fontSize: rs(18) },
  itemLabel: { flex: 1, fontSize: rs(14), color: "#374151", fontWeight: "500" },
  itemLabelActive: { color: "#2D6CDF", fontWeight: "700" },
  check: { color: "#2D6CDF", fontSize: rs(14), fontWeight: "700" },
});
