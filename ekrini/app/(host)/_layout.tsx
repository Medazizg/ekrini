import { Tabs, useRouter } from "expo-router";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

// ─── Responsive ───────────────────────────────────────────────────────────────
const { width: W } = Dimensions.get("window");
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.3));
const hp = (p: number) => (Dimensions.get("window").height * p) / 100;

// ─── Tab definition ───────────────────────────────────────────────────────────
// name === null → FAB (no tab index, navigates via push)
const TABS: {
  name: string | null;
  icon: string;
  label: string;
}[] = [
  { name: "dashboard",     icon: "home-variant",           label: "Home"      },
  { name: "bookings",      icon: "calendar-clock-outline", label: "Bookings"  },
  { name: null,            icon: "plus",                   label: "Add"       },
  { name: "messages",      icon: "message-text-outline",   label: "Messages"  },
  { name: "notifications", icon: "bell-outline",           label: "Alerts"    },
];

// ─── Custom tab bar ───────────────────────────────────────────────────────────
function HostTabBar({ state, navigation, descriptors }: any) {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const activeScreen: string = state.routeNames[state.index] ?? "";

  // Hide when the active screen requests it (e.g. messages chat view)
  const activeKey = state.routes[state.index]?.key;
  const tabBarStyle = (descriptors?.[activeKey]?.options as any)?.tabBarStyle;
  if (tabBarStyle?.display === "none") return null;

  return (
    <View style={[T.bar, { paddingBottom: insets.bottom + hp(0.4) }]}>
      {TABS.map((tab) => {
        // ── Centre FAB ──
        if (tab.name === null) {
          return (
            <TouchableOpacity
              key="__add__"
              style={T.fabWrap}
              onPress={() => router.push("/(host)/add-listing-type" as any)}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={["#2563EB", "#7C3AED"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={T.fab}
              >
                <MaterialCommunityIcons name="plus" size={rs(26)} color="#fff" />
              </LinearGradient>
              <Text style={T.fabLabel}>{tab.label}</Text>
            </TouchableOpacity>
          );
        }

        // ── Normal tab button ──
        const active = activeScreen === tab.name;
        return (
          <TouchableOpacity
            key={tab.name}
            style={T.item}
            onPress={() => navigation.navigate(tab.name)}
            activeOpacity={0.7}
          >
            {active ? (
              <LinearGradient
                colors={["#2563EB", "#7C3AED"]}
                style={T.iconBox}
              >
                <MaterialCommunityIcons
                  name={tab.icon as any}
                  size={rs(18)}
                  color="#fff"
                />
              </LinearGradient>
            ) : (
              <View style={T.iconBox}>
                <MaterialCommunityIcons
                  name={tab.icon as any}
                  size={rs(22)}
                  color="#9CA3AF"
                />
              </View>
            )}
            <Text style={[T.label, active && T.labelActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const T = StyleSheet.create({
  bar: {
    flexDirection: "row",
    backgroundColor: "#fff",
    paddingTop: hp(1),
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 12,
  },
  item: {
    flex: 1,
    alignItems: "center",
    gap: hp(0.4),
  },
  iconBox: {
    width: rs(38),
    height: rs(38),
    borderRadius: rs(12),
    alignItems: "center",
    justifyContent: "center",
  },
  label:       { fontSize: rs(9.5), color: "#9CA3AF", fontWeight: "600" },
  labelActive: { color: "#2563EB" },

  // FAB
  fabWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-start",
    marginTop: -hp(1.8),
    gap: hp(0.4),
  },
  fab: {
    width: rs(52),
    height: rs(52),
    borderRadius: rs(16),
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#2563EB",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 10,
  },
  fabLabel: { fontSize: rs(9.5), color: "#2563EB", fontWeight: "700" },
});

// ─── Layout ───────────────────────────────────────────────────────────────────
export default function HostLayout() {
  return (
    <Tabs
      tabBar={(props) => <HostTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      {/* Visible tab screens — order matches TABS array (skipping FAB slot) */}
      <Tabs.Screen name="dashboard"     />
      <Tabs.Screen name="bookings"      />
      <Tabs.Screen name="messages"      />
      <Tabs.Screen name="notifications" />

      {/* Accessible but not shown in tab bar */}
      <Tabs.Screen name="profile"       options={{ href: null }} />
      <Tabs.Screen name="settings"      options={{ href: null }} />
      <Tabs.Screen name="listings"      options={{ href: null }} />
      <Tabs.Screen name="add-listing-type" options={{ href: null }} />
      <Tabs.Screen name="add-property"     options={{ href: null }} />
      <Tabs.Screen name="add-car"          options={{ href: null }} />
      <Tabs.Screen name="edit-car"         options={{ href: null }} />
      <Tabs.Screen name="edit-property"    options={{ href: null }} />
      <Tabs.Screen name="availability"     options={{ href: null }} />
    </Tabs>
  );
}
