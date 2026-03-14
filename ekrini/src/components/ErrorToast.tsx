import React, {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Dimensions,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";

// ─── Types ────────────────────────────────────────────────────────────────────
type ToastType = "error" | "success" | "warning" | "info";

type ToastConfig = {
  message: string;
  type: ToastType;
  duration?: number;
};

type ToastContextValue = {
  showError:   (msg: string, duration?: number) => void;
  showSuccess: (msg: string, duration?: number) => void;
  showWarning: (msg: string, duration?: number) => void;
  showInfo:    (msg: string, duration?: number) => void;
};

// ─── Theme map ────────────────────────────────────────────────────────────────
const THEME: Record<ToastType, { bg: string; border: string; icon: string; iconColor: string; titleColor: string }> = {
  error:   { bg: "#FEF2F2", border: "#FCA5A5", icon: "alert-circle",        iconColor: "#EF4444", titleColor: "#991B1B" },
  success: { bg: "#F0FDF4", border: "#86EFAC", icon: "check-circle",        iconColor: "#22C55E", titleColor: "#166534" },
  warning: { bg: "#FFFBEB", border: "#FCD34D", icon: "alert",               iconColor: "#F59E0B", titleColor: "#92400E" },
  info:    { bg: "#EFF6FF", border: "#93C5FD", icon: "information-outline",  iconColor: "#3B82F6", titleColor: "#1E3A8A" },
};

const TITLE: Record<ToastType, string> = {
  error:   "Error",
  success: "Success",
  warning: "Warning",
  info:    "Info",
};

const { width: W } = Dimensions.get("window");
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.3));

// ─── Context ──────────────────────────────────────────────────────────────────
const ToastContext = createContext<ToastContextValue>({
  showError:   () => {},
  showSuccess: () => {},
  showWarning: () => {},
  showInfo:    () => {},
});

export const useToast = () => useContext(ToastContext);

// ─── Provider + Toast UI ─────────────────────────────────────────────────────
export function ErrorToastProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast]   = useState<ToastConfig | null>(null);
  const [visible, setVisible] = useState(false);

  const translateY = useRef(new Animated.Value(120)).current;
  const opacity    = useRef(new Animated.Value(0)).current;
  const scaleAnim  = useRef(new Animated.Value(0.92)).current;
  const timerRef   = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    Animated.parallel([
      Animated.timing(translateY, { toValue: 120, duration: 280, useNativeDriver: true }),
      Animated.timing(opacity,    { toValue: 0,   duration: 240, useNativeDriver: true }),
      Animated.timing(scaleAnim,  { toValue: 0.92, duration: 280, useNativeDriver: true }),
    ]).start(() => {
      setVisible(false);
      setToast(null);
    });
  }, [translateY, opacity, scaleAnim]);

  const show = useCallback((config: ToastConfig) => {
    if (timerRef.current) clearTimeout(timerRef.current);

    // Reset position before showing
    translateY.setValue(120);
    opacity.setValue(0);
    scaleAnim.setValue(0.92);

    setToast(config);
    setVisible(true);

    Animated.parallel([
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true, damping: 18, stiffness: 200 }),
      Animated.timing(opacity,    { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(scaleAnim,  { toValue: 1, useNativeDriver: true, damping: 18, stiffness: 200 }),
    ]).start();

    timerRef.current = setTimeout(dismiss, config.duration ?? 4000);
  }, [translateY, opacity, scaleAnim, dismiss]);

  const showError   = useCallback((msg: string, duration?: number) => show({ message: msg, type: "error",   duration }), [show]);
  const showSuccess = useCallback((msg: string, duration?: number) => show({ message: msg, type: "success", duration }), [show]);
  const showWarning = useCallback((msg: string, duration?: number) => show({ message: msg, type: "warning", duration }), [show]);
  const showInfo    = useCallback((msg: string, duration?: number) => show({ message: msg, type: "info",    duration }), [show]);

  const theme = toast ? THEME[toast.type] : THEME.error;

  return (
    <ToastContext.Provider value={{ showError, showSuccess, showWarning, showInfo }}>
      {children}

      {visible && toast && (
        <Animated.View
          style={[
            S.container,
            {
              bottom: insets.bottom + (Platform.OS === "ios" ? 24 : 20),
              transform: [{ translateY }, { scale: scaleAnim }],
              opacity,
            },
          ]}
          pointerEvents="box-none"
        >
          <Pressable onPress={dismiss} style={S.pressable}>
            <View style={[S.card, { backgroundColor: theme.bg, borderColor: theme.border }]}>
              {/* Left accent bar */}
              <View style={[S.accentBar, { backgroundColor: theme.iconColor }]} />

              {/* Icon */}
              <View style={[S.iconWrap, { backgroundColor: theme.iconColor + "18" }]}>
                <MaterialCommunityIcons
                  name={theme.icon as any}
                  size={rs(22)}
                  color={theme.iconColor}
                />
              </View>

              {/* Text */}
              <View style={S.textWrap}>
                <Text style={[S.title, { color: theme.titleColor }]}>{TITLE[toast.type]}</Text>
                <Text style={[S.message, { color: theme.titleColor + "CC" }]} numberOfLines={3}>
                  {toast.message}
                </Text>
              </View>

              {/* Close */}
              <TouchableOpacity onPress={dismiss} style={S.closeBtn} hitSlop={10} activeOpacity={0.7}>
                <MaterialCommunityIcons name="close" size={rs(16)} color={theme.iconColor} />
              </TouchableOpacity>
            </View>
          </Pressable>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  container: {
    position: "absolute",
    left: 16,
    right: 16,
    zIndex: 9999,
    elevation: 20,
  },
  pressable: {
    width: "100%",
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1.5,
    overflow: "hidden",
    gap: 10,
    paddingVertical: 14,
    paddingRight: 12,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 16,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  accentBar: {
    width: 4,
    alignSelf: "stretch",
    borderTopLeftRadius: 18,
    borderBottomLeftRadius: 18,
  },
  iconWrap: {
    width: rs(40),
    height: rs(40),
    borderRadius: rs(12),
    alignItems: "center",
    justifyContent: "center",
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: rs(13.5),
    fontWeight: "800",
    letterSpacing: 0.1,
  },
  message: {
    fontSize: rs(12.5),
    fontWeight: "500",
    lineHeight: rs(18),
  },
  closeBtn: {
    width: rs(28),
    height: rs(28),
    borderRadius: rs(8),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.05)",
  },
});
