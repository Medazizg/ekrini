import { useEffect, useState, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Dimensions,
  ActivityIndicator,
  Keyboard,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import WebView from "react-native-webview";
import { supabase } from "@/src/services/supabase";
import { useLanguage } from "@/src/features/auth/LanguageContext";

// ── Layout ────────────────────────────────────────────────────────────────────
const { width: W } = Dimensions.get("window");
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (Dimensions.get("window").height * p) / 100;

// ── Brand ─────────────────────────────────────────────────────────────────────
const G1 = "#2563EB";
const G2 = "#7C3AED";

// ── Types ─────────────────────────────────────────────────────────────────────
type MapProp = {
  id: string;
  title: string;
  price: number;
  currency: string;
  price_type: string;
  latitude: number;
  longitude: number;
  images: string[] | null;
  address: string | null;
  property_type: string | null;
  user_id: string;
  description: string | null;
  amenities: string[] | null;
  guests: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
};

// ── Leaflet HTML — clustering + zone search + tap pill → open detail ──────────
const MAP_HTML = `<!DOCTYPE html>
<html><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script src="https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js"></script>
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  html,body,#map{width:100%;height:100%}
  .leaflet-control-zoom{display:none}
  .leaflet-cluster-anim .leaflet-marker-icon{transition:.25s ease}

  /* ── Individual price pill ── */
  .pill{
    background:#fff;
    border-radius:22px;
    padding:6px 13px;
    font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
    font-weight:800;
    font-size:12px;
    color:#0F172A;
    box-shadow:0 2px 12px rgba(0,0,0,.18),0 1px 3px rgba(0,0,0,.1);
    white-space:nowrap;
    pointer-events:none;
    border:2px solid rgba(255,255,255,.9);
  }
  .pill.tap{
    background:linear-gradient(135deg,#2563EB,#7C3AED);
    color:#fff;
    box-shadow:0 4px 18px rgba(124,58,237,.55);
    transform:scale(1.12);
    transition:all .12s ease;
  }

  /* ── Cluster bubble ── */
  .clu{
    border-radius:50%;
    display:flex;
    align-items:center;
    justify-content:center;
    font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
    font-weight:900;
    color:#fff;
    background:linear-gradient(135deg,#2563EB,#7C3AED);
    border:3px solid rgba(255,255,255,.95);
    box-shadow:0 4px 18px rgba(99,30,237,.45);
    letter-spacing:-0.5px;
  }
  .clu-s{width:42px;height:42px;font-size:14px}
  .clu-m{width:54px;height:54px;font-size:15px;box-shadow:0 5px 22px rgba(99,30,237,.5)}
  .clu-l{width:66px;height:66px;font-size:17px;box-shadow:0 6px 26px rgba(99,30,237,.55)}

  /* Pulsing ring on large clusters */
  .clu-l::after{
    content:'';
    position:absolute;
    inset:-6px;
    border-radius:50%;
    border:3px solid rgba(124,58,237,.3);
    animation:pulse 2s ease infinite;
  }
  @keyframes pulse{0%,100%{transform:scale(1);opacity:.6}50%{transform:scale(1.12);opacity:.2}}
</style>
</head>
<body><div id="map"></div>
<script>
var map=L.map('map',{zoomControl:false,attributionControl:false})
  .setView([36.8,10.1],7);
L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',{maxZoom:19}).addTo(map);

/* ── Cluster group ── */
var cg=L.markerClusterGroup({
  iconCreateFunction:function(c){
    var n=c.getChildCount();
    var cls=n<10?'clu-s':n<100?'clu-m':'clu-l';
    var sz=n<10?42:n<100?54:66;
    return L.divIcon({
      html:'<div class="clu '+cls+'">'+n+'</div>',
      className:'',iconSize:[sz,sz],iconAnchor:[sz/2,sz/2]
    });
  },
  maxClusterRadius:70,
  spiderfyOnMaxZoom:true,
  showCoverageOnHover:false,
  zoomToBoundsOnClick:true,
  animate:true,
  animateAddingMarkers:false
});
map.addLayer(cg);

function sym(c){return c==='USD'?'$':c==='EUR'?'€':'TND ';}
function ptS(pt){return pt==='month'?'/mo':pt==='week'?'/wk':'/n';}

function setProperties(props){
  cg.clearLayers();
  var layers=[];
  props.forEach(function(p){
    if(!p.latitude||!p.longitude)return;
    var label=sym(p.currency)+Number(p.price).toLocaleString()+ptS(p.price_type);
    var icon=L.divIcon({
      html:'<div class="pill" id="pill-'+p.id+'">'+label+'</div>',
      className:'',iconSize:null,iconAnchor:null
    });
    var m=L.marker([p.latitude,p.longitude],{icon:icon,riseOnHover:true});
    m.on('click',function(e){
      L.DomEvent.stopPropagation(e);
      var el=document.getElementById('pill-'+p.id);
      if(el)el.classList.add('tap');
      setTimeout(function(){
        window.ReactNativeWebView.postMessage(JSON.stringify({type:'open',prop:p}));
      },120);
    });
    layers.push(m);
  });
  cg.addLayers(layers);
}

/* ── Fly to a zone/city by coordinates ── */
function flyToZone(lat,lon,zoom){
  map.flyTo([parseFloat(lat),parseFloat(lon)],zoom||13,{animate:true,duration:1.2});
}

/* ── Fit map to bounding box returned by geocoder ── */
function fitBounds(south,west,north,east){
  map.flyToBounds([[parseFloat(south),parseFloat(west)],[parseFloat(north),parseFloat(east)]],
    {animate:true,duration:1.2,padding:[40,40]});
}
</script>
</body></html>`;

// ── Screen ────────────────────────────────────────────────────────────────────
export default function ExploreMapScreen() {
  const router       = useRouter();
  const insets       = useSafeAreaInsets();
  const { t, isRTL } = useLanguage();

  const webRef = useRef<WebView>(null);

  const [allProps,    setAllProps]    = useState<MapProp[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [zoneQuery,   setZoneQuery]   = useState("");
  const [zoneLoading, setZoneLoading] = useState(false);
  const [zoneError,   setZoneError]   = useState("");

  // ── Fetch all located properties + Realtime sync ───────────────────────────
  useEffect(() => {
    const SELECT =
      "id,title,price,currency,price_type,latitude,longitude,images,address,property_type,user_id,description,amenities,guests,bedrooms,bathrooms";

    supabase
      .from("properties")
      .select(SELECT)
      .eq("is_active", true)
      .not("latitude", "is", null)
      .limit(2000)
      .then(({ data }) => {
        if (data) setAllProps(data as MapProp[]);
        setLoading(false);
      });

    const channel = supabase
      .channel("explore_map_properties")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "properties" },
        (payload) => {
          if (payload.eventType === "DELETE") {
            setAllProps((prev) => prev.filter((p) => p.id !== (payload.old as any).id));
          } else if (payload.eventType === "INSERT") {
            const n = payload.new as any;
            if (n.is_active && n.latitude) {
              setAllProps((prev) => [...prev, n as MapProp]);
            }
          } else if (payload.eventType === "UPDATE") {
            const n = payload.new as any;
            if (!n.is_active || !n.latitude) {
              setAllProps((prev) => prev.filter((p) => p.id !== n.id));
            } else {
              setAllProps((prev) =>
                prev.map((p) => (p.id === n.id ? { ...p, ...n } : p))
              );
            }
          }
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  // ── Inject markers after WebView loads ─────────────────────────────────────
  const injectProps = useCallback(() => {
    if (allProps.length && webRef.current) {
      webRef.current.injectJavaScript(
        `setProperties(${JSON.stringify(allProps)}); true;`
      );
    }
  }, [allProps]);

  useEffect(() => {
    if (!loading) injectProps();
  }, [allProps, loading, injectProps]);

  // ── Zone search: geocode with Nominatim then fly the map ───────────────────
  const searchZone = useCallback(async () => {
    const q = zoneQuery.trim();
    if (!q) return;
    Keyboard.dismiss();
    setZoneError("");
    setZoneLoading(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1`,
        { headers: { "User-Agent": "EkriniApp/1.0" } }
      );
      const data = await res.json();
      if (data?.[0]) {
        const { lat, lon, boundingbox } = data[0];
        if (boundingbox?.length === 4) {
          // boundingbox: [south, north, west, east]
          webRef.current?.injectJavaScript(
            `fitBounds(${boundingbox[0]},${boundingbox[2]},${boundingbox[1]},${boundingbox[3]}); true;`
          );
        } else {
          webRef.current?.injectJavaScript(
            `flyToZone(${lat},${lon},13); true;`
          );
        }
      } else {
        setZoneError(t("no_results") || "No results found");
      }
    } catch {
      setZoneError(t("unexpected_error") || "Error");
    } finally {
      setZoneLoading(false);
    }
  }, [zoneQuery, t]);

  // ── WebView → RN: navigate directly to property detail ────────────────────
  const onMessage = (e: any) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data);
      if (msg.type === "open" && msg.prop) {
        const p = msg.prop as MapProp;
        router.push({
          pathname: "/(client)/property-detail",
          params: {
            id: p.id,
            data: JSON.stringify({
              id:            p.id,
              title:         p.title,
              description:   p.description   ?? null,
              price:         p.price,
              currency:      p.currency,
              price_type:    p.price_type,
              property_type: p.property_type ?? null,
              images:        p.images        ?? null,
              address:       p.address       ?? null,
              amenities:     p.amenities     ?? null,
              guests:        p.guests        ?? null,
              bedrooms:      p.bedrooms      ?? null,
              bathrooms:     p.bathrooms     ?? null,
              latitude:      p.latitude,
              longitude:     p.longitude,
              host_id:       p.user_id,
              host_name:     "",
              host_email:    "",
              host_phone:    "",
            }),
          },
        } as any);
      }
    } catch { /* ignore */ }
  };

  return (
    <View style={S.screen}>

      {/* ── Header ── */}
      <LinearGradient
        colors={[G1, G2]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[S.header, { paddingTop: insets.top + rs(10) }]}
      >
        <TouchableOpacity style={S.backBtn} onPress={() => router.back()} activeOpacity={0.8}>
          <MaterialCommunityIcons
            name={isRTL ? "arrow-right" : "arrow-left"}
            size={rs(22)}
            color="#fff"
          />
        </TouchableOpacity>
        <View style={S.headerCenter}>
          <MaterialCommunityIcons name="map-search-outline" size={rs(18)} color="rgba(255,255,255,0.85)" />
          <Text style={S.headerTitle}>{t("explore_map") || "Explore Map"}</Text>
          {!loading && allProps.length > 0 && (
            <View style={S.countBadge}>
              <Text style={S.countTxt}>{allProps.length}</Text>
            </View>
          )}
        </View>
        <View style={{ width: rs(40) }} />
      </LinearGradient>

      {/* ── Zone search bar ── */}
      <View style={S.zoneBarWrap}>
        <View style={[S.zoneBar, isRTL && { flexDirection: "row-reverse" }]}>
          <MaterialCommunityIcons name="map-marker-radius-outline" size={rs(18)} color="#6B7280" />
          <TextInput
            style={[S.zoneInput, isRTL && { textAlign: "right" }]}
            placeholder={t("search_zone_ph") || "Search zone or city…"}
            placeholderTextColor="#9CA3AF"
            value={zoneQuery}
            onChangeText={v => { setZoneQuery(v); setZoneError(""); }}
            returnKeyType="search"
            onSubmitEditing={searchZone}
            autoCorrect={false}
          />
          {zoneLoading ? (
            <ActivityIndicator size="small" color={G1} />
          ) : zoneQuery.length > 0 ? (
            <TouchableOpacity
              onPress={() => { setZoneQuery(""); setZoneError(""); }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialCommunityIcons name="close-circle" size={rs(18)} color="#9CA3AF" />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            style={S.zoneSearchBtn}
            onPress={searchZone}
            disabled={!zoneQuery.trim() || zoneLoading}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={[G1, G2]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={S.zoneSearchBtnGrad}
            >
              <MaterialCommunityIcons name="magnify" size={rs(16)} color="#fff" />
            </LinearGradient>
          </TouchableOpacity>
        </View>
        {zoneError ? (
          <Text style={S.zoneError}>{zoneError}</Text>
        ) : null}
      </View>

      {/* ── Map ── */}
      <WebView
        ref={webRef}
        source={{ html: MAP_HTML }}
        onMessage={onMessage}
        onLoad={injectProps}
        javaScriptEnabled
        style={{ flex: 1 }}
      />

      {/* ── Loading overlay ── */}
      {loading && (
        <View style={S.loadOverlay}>
          <LinearGradient colors={[G1, G2]} style={S.loadCircle}>
            <ActivityIndicator size="large" color="#fff" />
          </LinearGradient>
          <Text style={S.loadTxt}>Loading properties…</Text>
        </View>
      )}

      {/* ── Empty hint ── */}
      {!loading && allProps.length === 0 && (
        <View style={S.emptyOverlay}>
          <MaterialCommunityIcons name="map-marker-off-outline" size={rs(48)} color="#CBD5E1" />
          <Text style={S.emptyTxt}>No properties with location yet</Text>
        </View>
      )}
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F5F7FB" },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: rs(16),
    paddingBottom: rs(14),
  },
  backBtn: {
    width: rs(40), height: rs(40), borderRadius: rs(20),
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 1, borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center", justifyContent: "center",
  },
  headerCenter: {
    flex: 1, flexDirection: "row", alignItems: "center",
    justifyContent: "center", gap: rs(7),
  },
  headerTitle: { fontSize: rs(17), fontWeight: "800", color: "#fff", letterSpacing: -0.3 },
  countBadge: {
    backgroundColor: "rgba(255,255,255,0.22)",
    borderRadius: rs(12),
    paddingHorizontal: rs(8),
    paddingVertical: rs(2),
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
  },
  countTxt: { fontSize: rs(11), fontWeight: "700", color: "#fff" },

  // Zone search bar
  zoneBarWrap: {
    backgroundColor: "#fff",
    paddingHorizontal: wp(4),
    paddingTop: hp(1.2),
    paddingBottom: hp(0.8),
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 3,
  },
  zoneBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    paddingHorizontal: wp(3.5),
    paddingVertical: hp(1),
    gap: wp(2),
  },
  zoneInput: {
    flex: 1,
    fontSize: rs(14),
    color: "#1F2937",
    padding: 0,
  },
  zoneSearchBtn: {
    marginLeft: wp(1),
  },
  zoneSearchBtnGrad: {
    width: rs(32),
    height: rs(32),
    borderRadius: rs(10),
    alignItems: "center",
    justifyContent: "center",
  },
  zoneError: {
    fontSize: rs(11),
    color: "#EF4444",
    marginTop: hp(0.5),
    marginLeft: wp(1),
  },

  loadOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(245,247,251,0.9)",
    alignItems: "center", justifyContent: "center", gap: rs(16),
  },
  loadCircle: {
    width: rs(68), height: rs(68), borderRadius: rs(22),
    alignItems: "center", justifyContent: "center",
  },
  loadTxt: { fontSize: rs(14), color: "#64748B", fontWeight: "600" },

  emptyOverlay: {
    position: "absolute", bottom: rs(80), left: 0, right: 0,
    alignItems: "center", gap: rs(10),
  },
  emptyTxt: { fontSize: rs(14), color: "#94A3B8", fontWeight: "600" },
});
