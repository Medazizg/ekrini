import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  Dimensions,
  RefreshControl,
  ScrollView,
  Modal,
  Pressable,
  ActivityIndicator,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/src/features/auth/AuthContext";
import { useProperties, useClientUnreadCount } from "@/src/hooks/useProperties";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import { Language } from "@/src/config/i18n";
import AppLogo from "@/src/components/AppLogo";

// ─── Layout ───────────────────────────────────────────────────────────────────
const { width: W } = Dimensions.get("window");
const SIDE_PAD = W * 0.04;
const CARD_GAP = W * 0.03;
const CARD_W   = (W - SIDE_PAD * 2 - CARD_GAP) / 2;
const IMG_H    = Math.round(CARD_W * 1.15);
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (Dimensions.get("window").height * p) / 100;
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.3));

// ─── Types ────────────────────────────────────────────────────────────────────
type Post = {
  id: string;
  title: string;
  description: string | null;
  price: number;
  currency: string;
  price_type: string;
  property_type: string | null;
  listing_category: string | null;
  images: string[] | null;
  address: string | null;
  amenities: string[] | null;
  guests: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  latitude: number | null;
  longitude: number | null;
  host_id: string;
  host_name: string;
  host_email: string;
  host_phone: string;
  discount_percent?: number | null;
  make?: string | null;
  model?: string | null;
  year?: number | null;
  transmission?: string | null;
  fuel_type?: string | null;
  seats?: number | null;
};

// "all" | "offers" | "price_low" | "price_high" | <any DB property_type>
type FilterKey = string;

// ─── Constants ────────────────────────────────────────────────────────────────
const LANGS: { code: Language; label: string; flag: string }[] = [
  { code: "en", label: "English",  flag: "🇬🇧" },
  { code: "fr", label: "Français", flag: "🇫🇷" },
  { code: "ar", label: "العربية",  flag: "🇹🇳" },
];

// Static chips that always appear before and after the dynamic type chips
const FILTER_START = [
  { key: "all", labelKey: "filter_all", icon: "view-grid-outline" },
] as const;
const FILTER_END = [
  { key: "offers",     labelKey: "filter_offers",    icon: "tag-outline" },
  { key: "price_low",  labelKey: "filter_price_up",  icon: "sort-ascending" },
  { key: "price_high", labelKey: "filter_price_down", icon: "sort-descending" },
] as const;

type ChipDef = { key: string; labelKey: string; icon: string };

const NAV_ITEMS = [
  { key: "home",     icon: "home-variant",          labelKey: "nav_home" },
  { key: "messages", icon: "message-text-outline",   labelKey: "messages" },
  { key: "offers",   icon: "tag-multiple-outline",   labelKey: "nav_offers" },
  { key: "profile",  icon: "account-circle-outline", labelKey: "nav_profile" },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────
const symChar = (c: string) =>
  c === "USD" ? "$" : c === "EUR" ? "€" : "TND ";

function getRating(id: string) {
  const s = id.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  return (3.8 + (s % 120) / 100).toFixed(1);
}
function getReviews(id: string) {
  const s = id.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  return 10 + (s % 190);
}

// ═══════════════════════════════════════════════════════════════════════════════
// SkeletonCard
// ═══════════════════════════════════════════════════════════════════════════════
const SkeletonCard = memo(function SkeletonCard() {
  const shimmer = useSharedValue(0.5);

  useEffect(() => {
    shimmer.value = withRepeat(
      withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const animStyle = useAnimatedStyle(() => ({ opacity: shimmer.value }));

  return (
    <Animated.View style={[SKS.card, animStyle]}>
      <View style={SKS.img} />
      <View style={SKS.body}>
        <View style={SKS.line} />
        <View style={[SKS.line, { width: "60%" }]} />
        <View style={[SKS.line, { width: "40%", marginTop: 4 }]} />
      </View>
    </Animated.View>
  );
});

const SKS = StyleSheet.create({
  card: {
    width: CARD_W,
    backgroundColor: "#fff",
    borderRadius: rs(18),
    overflow: "hidden",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  img:  { width: "100%", height: IMG_H, backgroundColor: "#E9ECEF" },
  body: { padding: wp(3), gap: 6 },
  line: { height: 11, borderRadius: 6, backgroundColor: "#E9ECEF", width: "80%" },
});

// ═══════════════════════════════════════════════════════════════════════════════
// ImageCarousel — swipe changes image, tap does NOT navigate
// ═══════════════════════════════════════════════════════════════════════════════
interface CarouselProps {
  images: string[];
  height: number;
}

const ImageCarousel = memo(function ImageCarousel({ images, height }: CarouselProps) {
  const count = images.length;
  const [current, setCurrent] = useState(0);

  const showNext = useCallback(
    () => setCurrent((i) => Math.min(i + 1, count - 1)),
    [count],
  );
  const showPrev = useCallback(
    () => setCurrent((i) => Math.max(i - 1, 0)),
    [],
  );

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-15, 15])
        .failOffsetY([-10, 10])
        .onEnd((e) => {
          if (e.translationX < -40) showNext();
          else if (e.translationX > 40) showPrev();
        }),
    [showNext, showPrev],
  );

  if (!count) {
    return (
      <View
        style={{
          height,
          backgroundColor: "#EEF2FF",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <MaterialCommunityIcons
          name="home-variant-outline"
          size={rs(36)}
          color="#A5B4FC"
        />
      </View>
    );
  }
  // (count > 0 falls through to carousel below)

  return (
    <GestureDetector gesture={pan}>
      <View style={{ height, overflow: "hidden" }}>
        <Image
          source={{ uri: images[current] }}
          style={{ width: "100%", height }}
          resizeMode="cover"
        />

        {/* Bottom gradient overlay */}
        <View
          style={StyleSheet.absoluteFillObject}
          pointerEvents="none"
        >
          <LinearGradient
            colors={["transparent", "rgba(0,0,0,0.42)"]}
            style={{ flex: 1 }}
          />
        </View>

        {/* Dot indicators */}
        {count > 1 && (
          <View style={CAR.dots}>
            {Array.from({ length: Math.min(count, 5) }).map((_, i) => (
              <View
                key={i}
                style={[CAR.dot, i === current && CAR.dotActive]}
              />
            ))}
          </View>
        )}
      </View>
    </GestureDetector>
  );
});

const CAR = StyleSheet.create({
  dots: {
    position: "absolute",
    bottom: 7,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
  },
  dot:       { width: 5,  height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.5)" },
  dotActive: { width: 14, height: 5, borderRadius: 3, backgroundColor: "#fff" },
});

// ═══════════════════════════════════════════════════════════════════════════════
// FilterChip — animated scale on press
// ═══════════════════════════════════════════════════════════════════════════════
interface ChipProps {
  f: ChipDef;
  active: boolean;
  onPress: () => void;
  label: string;
}

const FilterChip = memo(function FilterChip({ f, active, onPress, label }: ChipProps) {
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePress = () => {
    scale.value = withSpring(0.88, { damping: 10 }, () => {
      scale.value = withSpring(1, { damping: 10 });
    });
    onPress();
  };

  return (
    <TouchableOpacity onPress={handlePress} activeOpacity={1}>
      <Animated.View style={animStyle}>
        {active ? (
          <LinearGradient
            colors={["#2563EB", "#7C3AED"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={FC.active}
          >
            <MaterialCommunityIcons
              name={f.icon as any}
              size={rs(12)}
              color="#fff"
            />
            <Text style={FC.activeTxt}>{label}</Text>
          </LinearGradient>
        ) : (
          <View style={FC.chip}>
            <MaterialCommunityIcons
              name={f.icon as any}
              size={rs(12)}
              color="#6B7280"
            />
            <Text style={FC.chipTxt}>{label}</Text>
          </View>
        )}
      </Animated.View>
    </TouchableOpacity>
  );
});

const FC = StyleSheet.create({
  active: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: wp(3.5),
    paddingVertical: hp(0.75),
    borderRadius: 50,
  },
  activeTxt: { fontSize: rs(12), fontWeight: "700", color: "#fff" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: wp(3.5),
    paddingVertical: hp(0.75),
    borderRadius: 50,
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    backgroundColor: "#fff",
  },
  chipTxt: { fontSize: rs(12), color: "#6B7280", fontWeight: "600" },
});

// ═══════════════════════════════════════════════════════════════════════════════
// PropertyCard — memoized, scale press, heart bounce animation
// ═══════════════════════════════════════════════════════════════════════════════
interface CardProps {
  item: Post;
  isFav: boolean;
  onFavToggle: (id: string) => void;
  onPress: (id: string) => void;
  t: (key: string) => string;
  isRTL: boolean;
}

const PropertyCard = memo(
  function PropertyCard({ item, isFav, onFavToggle, onPress, t, isRTL }: CardProps) {
    const cardScale  = useSharedValue(1);
    const heartScale = useSharedValue(1);

    const cardStyle  = useAnimatedStyle(() => ({
      transform: [{ scale: cardScale.value }],
    }));
    const heartStyle = useAnimatedStyle(() => ({
      transform: [{ scale: heartScale.value }],
    }));

    const handleHeart = () => {
      heartScale.value = withSpring(1.45, { damping: 6 }, () => {
        heartScale.value = withSpring(1, { damping: 10 });
      });
      onFavToggle(item.id);
    };

    const imgs       = item.images ?? [];
    const hasOffer   = (item.discount_percent ?? 0) > 0;
    const discounted = hasOffer
      ? Math.round(item.price * (1 - item.discount_percent! / 100))
      : null;
    const priceType =
      item.price_type === "month" ? t("per_month_unit") :
      item.price_type === "week"  ? t("per_week_unit")  : t("per_night_unit");
    const rating  = getRating(item.id);
    const reviews = getReviews(item.id);

    return (
      <Animated.View style={[PC.card, cardStyle]}>

        {/* ── Swipeable image carousel ── */}
        <ImageCarousel images={imgs} height={IMG_H} />

        {/* ── Heart button (absolute, over image) ── */}
        <Animated.View style={[PC.heartWrap, heartStyle]}>
          <TouchableOpacity
            onPress={handleHeart}
            activeOpacity={0.85}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <MaterialCommunityIcons
              name={isFav ? "heart" : "heart-outline"}
              size={rs(17)}
              color={isFav ? "#F43F5E" : "#fff"}
            />
          </TouchableOpacity>
        </Animated.View>

        {/* ── Offer badge ── */}
        {hasOffer && (
          <View style={PC.offerBadge}>
            <Text style={PC.offerTxt}>-{item.discount_percent}%</Text>
          </View>
        )}

        {/* ── Type pill ── */}
        {item.listing_category === "car" ? (
          <View style={[PC.typePill, { backgroundColor: "rgba(14,165,233,0.75)" }]}>
            <MaterialCommunityIcons name="car" size={rs(9)} color="#fff" style={{ marginRight: 2 }} />
            <Text style={PC.typePillTxt}>
              {[item.make, item.model].filter(Boolean).join(" ") || "Car"}
            </Text>
          </View>
        ) : item.property_type ? (
          <View style={PC.typePill}>
            <Text style={PC.typePillTxt}>{item.property_type}</Text>
          </View>
        ) : null}

        {/* ── Card body — tap to navigate ── */}
        <Pressable
          style={PC.body}
          onPress={() => onPress(item.id)}
          onPressIn={() => {
            cardScale.value = withSpring(0.96, { damping: 15 });
          }}
          onPressOut={() => {
            cardScale.value = withSpring(1, { damping: 15 });
          }}
        >
          {/* Price */}
          <View style={[PC.row, isRTL && PC.rowR]}>
            {hasOffer ? (
              <>
                <Text style={PC.priceOld}>
                  {symChar(item.currency)}{item.price.toLocaleString()}
                </Text>
                <Text style={PC.priceNew}>
                  {symChar(item.currency)}{discounted!.toLocaleString()}
                </Text>
              </>
            ) : (
              <Text style={PC.priceMain}>
                {symChar(item.currency)}{item.price.toLocaleString()}
              </Text>
            )}
            <Text style={PC.priceUnit}>/{priceType}</Text>
          </View>

          {/* Title */}
          <Text
            style={[PC.title, isRTL && { textAlign: "right" }]}
            numberOfLines={2}
          >
            {item.title}
          </Text>

          {/* Address */}
          {item.address ? (
            <View style={[PC.row, isRTL && PC.rowR]}>
              <MaterialCommunityIcons
                name="map-marker-outline"
                size={rs(10)}
                color="#9CA3AF"
              />
              <Text style={PC.addr} numberOfLines={1}>
                {item.address}
              </Text>
            </View>
          ) : null}

          {/* Rating */}
          <View style={[PC.row, isRTL && PC.rowR, { marginTop: 3 }]}>
            <MaterialCommunityIcons name="star" size={rs(11)} color="#F59E0B" />
            <Text style={PC.ratingVal}>{rating}</Text>
            <Text style={PC.ratingCount}>({reviews})</Text>
          </View>
        </Pressable>
      </Animated.View>
    );
  },
);

const PC = StyleSheet.create({
  card: {
    width: CARD_W,
    backgroundColor: "#fff",
    borderRadius: rs(20),
    overflow: "hidden",
    shadowColor: "#3B3DBF",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 6,
  },
  row:  { flexDirection: "row",         alignItems: "center", gap: 3 },
  rowR: { flexDirection: "row-reverse" },

  // Overlays — absolute relative to card root
  heartWrap: {
    position: "absolute",
    top: hp(1), right: wp(2.5),
    width: rs(28), height: rs(28), borderRadius: rs(14),
    backgroundColor: "rgba(0,0,0,0.38)",
    alignItems: "center", justifyContent: "center",
  },
  offerBadge: {
    position: "absolute",
    top: hp(1), left: wp(2.5),
    backgroundColor: "#F43F5E",
    paddingHorizontal: wp(2),
    paddingVertical: hp(0.3),
    borderRadius: 50,
  },
  offerTxt: { fontSize: rs(9.5), fontWeight: "800", color: "#fff" },

  typePill: {
    position: "absolute",
    top: IMG_H - hp(3.8),
    left: wp(2.5),
    backgroundColor: "rgba(0,0,0,0.48)",
    paddingHorizontal: wp(2),
    paddingVertical: hp(0.25),
    borderRadius: 50,
  },
  typePillTxt: {
    fontSize: rs(9),
    color: "#fff",
    fontWeight: "600",
    textTransform: "capitalize",
  },

  // Body
  body:      { padding: wp(2.8), paddingTop: hp(1), gap: 3 },
  priceMain: { fontSize: rs(13.5), fontWeight: "800", color: "#111827" },
  priceOld:  { fontSize: rs(9.5),  color: "#9CA3AF", textDecorationLine: "line-through" },
  priceNew:  { fontSize: rs(13.5), fontWeight: "800", color: "#F43F5E" },
  priceUnit: { fontSize: rs(9),    color: "#9CA3AF" },

  title: {
    fontSize: rs(11.5),
    fontWeight: "700",
    color: "#1F2937",
    lineHeight: rs(16),
  },
  addr: { fontSize: rs(9.5), color: "#9CA3AF", flex: 1, marginLeft: 2 },

  ratingVal:   { fontSize: rs(10),  fontWeight: "700", color: "#1F2937" },
  ratingCount: { fontSize: rs(9),   color: "#9CA3AF" },
});

// ═══════════════════════════════════════════════════════════════════════════════
// HomeScreen
// ═══════════════════════════════════════════════════════════════════════════════
export default function HomeScreen() {
  const router  = useRouter();
  const insets  = useSafeAreaInsets();
  const { user, session, loading } = useAuth();
  const { t, isRTL, language, setLanguage } = useLanguage();

  const role      = (user?.user_metadata?.role as string) || "client";
  const isHost    = role === "host";

  const [activeFilter,   setActiveFilter]   = useState<FilterKey>("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | "housing" | "car">("all");
  const [favorites,      setFavorites]      = useState<Set<string>>(new Set());
  const [activeNav,      setActiveNav]      = useState("home");
  const [langModal,      setLangModal]      = useState(false);

  const {
    posts,
    isLoading: loadingFeed,
    isRefetching: refreshing,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    refetch,
  } = useProperties();

  const unread = useClientUnreadCount(user?.id);

  useEffect(() => {
    if (!loading && isHost) router.replace("/(host)/dashboard" as any);
  }, [loading, isHost, router]);

  useEffect(() => {
    if (!loading && !session) router.replace("/(auth)/role-selection" as any);
  }, [loading, session, router]);

  // Distinct property types that exist in the current posts — drives dynamic chips
  const dynamicTypes = useMemo(
    () =>
      [...new Set(posts.map((p) => p.property_type).filter(Boolean))] as string[],
    [posts],
  );

  // Full chip list: All → DB types → Offers → Price ↑↓
  const allFilters = useMemo<ChipDef[]>(
    () => [
      ...FILTER_START,
      ...dynamicTypes.map((typeName) => ({
        key: typeName.toLowerCase(),
        labelKey: typeName, // raw type string — used as label directly
        icon: "home-outline",
      })),
      ...FILTER_END,
    ],
    [dynamicTypes],
  );

  const displayPosts = useMemo(() => {
    let r = [...posts];
    // category filter first
    if (categoryFilter === "housing") r = r.filter((p) => !p.listing_category || p.listing_category === "housing");
    else if (categoryFilter === "car") r = r.filter((p) => p.listing_category === "car");
    // sub-filter
    if      (activeFilter === "all")        { /* show all */ }
    else if (activeFilter === "offers")     r = r.filter((p) => (p.discount_percent ?? 0) > 0);
    else if (activeFilter === "price_low")  r = [...r].sort((a, b) => a.price - b.price);
    else if (activeFilter === "price_high") r = [...r].sort((a, b) => b.price - a.price);
    else /* dynamic DB type */              r = r.filter((p) => p.property_type?.toLowerCase() === activeFilter);
    return r;
  }, [posts, activeFilter, categoryFilter]);

  const toggleFav = useCallback((id: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) { next.delete(id); } else { next.add(id); }
      return next;
    });
  }, []);

  const handlePostPress = useCallback(
    (id: string, item?: Post) => {
      router.push({
        pathname: "/(client)/property-detail",
        params: { id, data: item ? JSON.stringify(item) : undefined },
      } as any);
    },
    [router],
  );

  const handleNav = (key: string) => {
    setActiveNav(key);
    if      (key === "messages") router.push("/(client)/messages" as any);
    else if (key === "profile")  router.push("/(client)/settings" as any);
    else if (key === "offers")   { setActiveFilter("offers"); setActiveNav("home"); }
  };

  if (loading || isHost)
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#F0F2F8" }}>
        <ActivityIndicator size="large" color="#4F46E5" />
      </View>
    );
  if (!user) return null;

  const renderCard = ({ item }: { item: Post }) => (
    <PropertyCard
      item={item}
      isFav={favorites.has(item.id)}
      onFavToggle={toggleFav}
      onPress={(id) => handlePostPress(id, item)}
      t={t}
      isRTL={isRTL}
    />
  );

  return (
    <View style={S.screen}>

      {/* ── Gradient header ── */}
      <LinearGradient
        colors={["#1D4ED8", "#7C3AED"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[S.header, { paddingTop: insets.top + hp(1) }]}
      >
        {/* Header row: 1 icon left | logo center | 2 icons right */}
        <View style={S.headerRow}>
          {/* Left icon — translate */}
          <TouchableOpacity
            style={S.glassBtn}
            onPress={() => setLangModal(true)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="translate" size={rs(20)} color="#fff" />
          </TouchableOpacity>

          {/* Center logo */}
          <AppLogo size={rs(48)} />

          {/* Right 2 icons */}
          <View style={S.headerBtns}>
            <TouchableOpacity
              style={S.glassBtn}
              onPress={() => router.push("/(client)/explore-map" as any)}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="map-search-outline" size={rs(20)} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity
              style={S.glassBtn}
              onPress={() => router.push("/(client)/messages" as any)}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="message-text-outline" size={rs(20)} color="#fff" />
              {unread > 0 && <View style={S.glassBadge} />}
            </TouchableOpacity>
          </View>
        </View>

        {/* Search bar */}
        <TouchableOpacity
          style={S.searchBar}
          onPress={() => router.push("/(client)/search" as any)}
          activeOpacity={0.9}
        >
          <MaterialCommunityIcons name="magnify" size={rs(18)} color="#9CA3AF" />
          <Text style={S.searchPlaceholder}>{t("search_location_ph")}</Text>
          <View style={S.searchTuneBtn}>
            <MaterialCommunityIcons name="tune-variant" size={rs(15)} color="#4F46E5" />
          </View>
        </TouchableOpacity>

        {/* Category tabs */}
        <View style={S.catRow}>
          {([
            { key: "all",     label: "All",     icon: "view-grid-outline" },
            { key: "housing", label: "Housing", icon: "home-city-outline" },
            { key: "car",     label: "Cars",    icon: "car-outline" },
          ] as const).map((cat) => (
            <TouchableOpacity
              key={cat.key}
              style={[S.catTab, categoryFilter === cat.key && S.catTabActive]}
              onPress={() => { setCategoryFilter(cat.key); setActiveFilter("all"); }}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons
                name={cat.icon as any}
                size={rs(14)}
                color={categoryFilter === cat.key ? "#fff" : "rgba(255,255,255,0.7)"}
              />
              <Text style={[S.catTabTxt, categoryFilter === cat.key && S.catTabTxtActive]}>
                {cat.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </LinearGradient>

      {/* ── Filter chips — blur glass background ── */}
      <BlurView intensity={90} tint="light" style={S.filterWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={S.filterList}
        >
          {allFilters.map((f) => (
            <FilterChip
              key={f.key}
              f={f}
              active={activeFilter === f.key}
              onPress={() => setActiveFilter(f.key)}
              label={
                // static chips use i18n keys; dynamic DB types are used as-is (capitalized)
                f.key === f.labelKey.toLowerCase()
                  ? f.labelKey.charAt(0).toUpperCase() + f.labelKey.slice(1)
                  : t(f.labelKey)
              }
            />
          ))}
        </ScrollView>
      </BlurView>

      {/* ── Feed ── */}
      <View style={{ flex: 1 }}>
        {loadingFeed && posts.length === 0 ? (
          // 2x2 skeleton grid — only on first ever load (no cache)
          <View style={S.skeletonGrid}>
            {[0, 1, 2, 3].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </View>
        ) : displayPosts.length === 0 ? (
          <View style={S.emptyState}>
            <MaterialCommunityIcons
              name="home-search-outline"
              size={72}
              color="#E5E7EB"
            />
            <Text style={S.emptyTxt}>{t("no_properties_yet")}</Text>
          </View>
        ) : (
          <FlatList
            data={displayPosts}
            keyExtractor={(item) => item.id}
            renderItem={renderCard}
            numColumns={2}
            columnWrapperStyle={S.columnWrapper}
            contentContainerStyle={S.grid}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => refetch()}
                tintColor="#4F46E5"
                colors={["#4F46E5"]}
              />
            }
            onEndReached={() => {
              if (hasNextPage && !isFetchingNextPage) fetchNextPage();
            }}
            onEndReachedThreshold={0.4}
            ItemSeparatorComponent={() => (
              <View style={{ height: CARD_GAP }} />
            )}
            ListFooterComponent={
              isFetchingNextPage ? (
                <ActivityIndicator
                  size="small"
                  color="#C7D2FE"
                  style={{ marginVertical: 20 }}
                />
              ) : null
            }
          />
        )}
      </View>

      {/* ── Bottom navigation ── */}
      <View style={[S.bottomNav, { paddingBottom: insets.bottom + hp(0.5) }]}>
        {NAV_ITEMS.map((item) => {
          const active = activeNav === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              style={S.navItem}
              onPress={() => handleNav(item.key)}
              activeOpacity={0.7}
            >
              {active ? (
                <LinearGradient
                  colors={["#2563EB", "#7C3AED"]}
                  style={S.navIconBox}
                >
                  <MaterialCommunityIcons
                    name={item.icon as any}
                    size={rs(18)}
                    color="#fff"
                  />
                </LinearGradient>
              ) : (
                <View style={S.navIconBox}>
                  <MaterialCommunityIcons
                    name={item.icon as any}
                    size={rs(22)}
                    color="#9CA3AF"
                  />
                </View>
              )}
              <Text style={[S.navLabel, active && S.navLabelActive]}>
                {t(item.labelKey)}
              </Text>
              {item.key === "messages" && unread > 0 ? (
                <View style={S.navBadge}>
                  <Text style={S.navBadgeTxt}>
                    {unread > 9 ? "9+" : String(unread)}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ── Language picker modal ── */}
      <Modal
        visible={langModal}
        transparent
        animationType="fade"
        onRequestClose={() => setLangModal(false)}
      >
        <Pressable style={S.langOverlay} onPress={() => setLangModal(false)}>
          <View style={S.langSheet}>
            <Text style={S.langTitle}>{t("settings_lang_title")}</Text>
            {LANGS.map((lang) => {
              const active = lang.code === language;
              return (
                <Pressable
                  key={lang.code}
                  style={[S.langItem, active && S.langItemActive]}
                  onPress={() => { setLanguage(lang.code); setLangModal(false); }}
                >
                  <Text style={S.langFlag}>{lang.flag}</Text>
                  <Text style={[S.langLabel, active && S.langLabelActive]}>
                    {lang.label}
                  </Text>
                  {active && (
                    <MaterialCommunityIcons
                      name="check-circle"
                      size={rs(18)}
                      color="#2563EB"
                    />
                  )}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>

    </View>
  );
}

// ─── Main Styles ──────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F0F2F8" },
  rowR:   { flexDirection: "row-reverse" as const },

  // ── Header ──────────────────────────────────────────────────────────────
  header: {
    paddingHorizontal: wp(5),
    paddingBottom: hp(2.2),
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    shadowColor: "#1D4ED8",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 14,
    elevation: 12,
    zIndex: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: hp(2),
  },
  greeting:  { fontSize: rs(12.5), color: "rgba(255,255,255,0.78)", fontWeight: "500" },
  firstName: { fontSize: rs(22),   color: "#fff", fontWeight: "800", maxWidth: wp(55) },
  headerBtns:{ flexDirection: "row", gap: wp(2.5) },

  glassBtn: {
    width: rs(40), height: rs(40), borderRadius: rs(20),
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center", justifyContent: "center",
    position: "relative",
  },
  glassBadge: {
    position: "absolute", top: rs(8), right: rs(8),
    width: rs(8), height: rs(8), borderRadius: rs(4),
    backgroundColor: "#F43F5E",
    borderWidth: 1.5, borderColor: "#5B21B6",
  },

  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: rs(16),
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.35),
    gap: wp(2.5),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  searchPlaceholder: { flex: 1, fontSize: rs(13.5), color: "#9CA3AF" },
  searchTuneBtn: {
    width: rs(30), height: rs(30), borderRadius: rs(10),
    backgroundColor: "#EEF2FF",
    alignItems: "center", justifyContent: "center",
  },

  // ── Category tabs ─────────────────────────────────────────────────────────
  catRow: {
    flexDirection: "row",
    gap: wp(2),
    marginTop: hp(1.5),
  },
  catTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: wp(1.5),
    paddingVertical: hp(0.9),
    borderRadius: 50,
    backgroundColor: "rgba(255,255,255,0.15)",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.25)",
  },
  catTabActive: {
    backgroundColor: "rgba(255,255,255,0.95)",
    borderColor: "transparent",
  },
  catTabTxt: {
    fontSize: rs(12.5),
    fontWeight: "700",
    color: "rgba(255,255,255,0.75)",
  },
  catTabTxtActive: {
    color: "#1D4ED8",
  },

  // ── Filter bar ───────────────────────────────────────────────────────────
  filterWrap: {
    zIndex: 5,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.05)",
  },
  filterList: {
    flexDirection: "row",
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.3),
    gap: wp(2.5),
  },

  // ── Grid ─────────────────────────────────────────────────────────────────
  grid: {
    paddingHorizontal: SIDE_PAD,
    paddingTop: hp(1.8),
    paddingBottom: hp(10),
  },
  columnWrapper: { gap: CARD_GAP },

  // ── Skeleton ─────────────────────────────────────────────────────────────
  skeletonGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: SIDE_PAD,
    paddingTop: hp(1.8),
    gap: CARD_GAP,
  },

  // ── Empty state ──────────────────────────────────────────────────────────
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", gap: hp(1.5) },
  emptyTxt:   { fontSize: rs(14), color: "#9CA3AF", fontWeight: "500", textAlign: "center" },

  // ── Bottom nav ───────────────────────────────────────────────────────────
  bottomNav: {
    flexDirection: "row",
    backgroundColor: "#fff",
    paddingTop: hp(1.2),
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 12,
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    gap: hp(0.4),
    position: "relative",
  },
  navIconBox: {
    width: rs(38), height: rs(38), borderRadius: rs(12),
    alignItems: "center", justifyContent: "center",
  },
  navLabel:       { fontSize: rs(9.5), color: "#9CA3AF", fontWeight: "600" },
  navLabelActive: { color: "#2563EB" },
  navBadge: {
    position: "absolute",
    top: 0, right: wp(7),
    backgroundColor: "#F43F5E",
    minWidth: rs(16), height: rs(16), borderRadius: rs(8),
    alignItems: "center", justifyContent: "center",
    paddingHorizontal: 3,
  },
  navBadgeTxt: { fontSize: rs(9), color: "#fff", fontWeight: "700" },

  // ── Language modal ───────────────────────────────────────────────────────
  langOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,15,35,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  langSheet: {
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: wp(5),
    width: wp(80),
    gap: hp(0.6),
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
    elevation: 12,
  },
  langTitle:       { fontSize: rs(16), fontWeight: "800", color: "#1F2937", marginBottom: hp(0.8) },
  langItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: wp(3),
    paddingVertical: hp(1.3),
    paddingHorizontal: wp(3),
    borderRadius: 14,
  },
  langItemActive:  { backgroundColor: "#EEF2FF" },
  langFlag:        { fontSize: rs(22) },
  langLabel:       { flex: 1, fontSize: rs(15), color: "#374151", fontWeight: "600" },
  langLabelActive: { color: "#2563EB", fontWeight: "700" },
});
