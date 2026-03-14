import React, { useState, useRef, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  StyleSheet,
  Dimensions,
  FlatList,
} from "react-native";
import { WebView } from "react-native-webview";
import { LinearGradient } from "expo-linear-gradient";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLanguage } from "@/src/features/auth/LanguageContext";

// ── Responsive helpers ────────────────────────────────────────────────────────
const { width: W, height: H } = Dimensions.get("window");
const wp = (p: number) => (W * p) / 100;
const hp = (p: number) => (H * p) / 100;
const rs = (n: number) => Math.round(n * Math.min(W / 375, 1.4));

// ── Theme ─────────────────────────────────────────────────────────────────────
const INDIGO       = "#4F46E5";
const BTN_START    = "#2563EB";
const BTN_END      = "#7C3AED";

// ── Types ─────────────────────────────────────────────────────────────────────
type NominatimResult = {
  place_id: string;
  display_name: string;
  lat: string;
  lon: string;
};

export interface LocationPickerProps {
  visible:     boolean;
  initialLat?: number | null;
  initialLng?: number | null;
  onClose:     () => void;
  onConfirm:   (lat: number, lng: number, address: string) => void;
}

// ── Map HTML builder ──────────────────────────────────────────────────────────
const buildMapHtml = (lat: number | null, lng: number | null) => {
  const cLat  = lat  ?? 36.8;
  const cLng  = lng  ?? 10.1;
  const zoom  = lat != null ? 14 : 7;
  const hasPin = lat != null;

  return `<!DOCTYPE html><html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body,#map{width:100%;height:100%;background:#f5f5f5}
@keyframes pin-drop{
  0%  {transform:translateY(-30px) rotate(-45deg);opacity:0}
  60% {transform:translateY(6px)   rotate(-45deg);opacity:1}
  80% {transform:translateY(-5px)  rotate(-45deg)}
  100%{transform:translateY(0)     rotate(-45deg);opacity:1}
}
.drop-anim{animation:pin-drop 0.55s cubic-bezier(.36,.07,.19,.97) forwards}
.leaflet-control-zoom{border:none!important;box-shadow:0 4px 16px rgba(0,0,0,.12)!important}
.leaflet-control-zoom a{border-radius:10px!important;color:#374151!important;font-weight:700!important;width:34px!important;height:34px!important;line-height:34px!important}
</style>
</head>
<body>
<div id="map"></div>
<script>
var map=L.map('map',{zoomControl:true,attributionControl:false}).setView([${cLat},${cLng}],${zoom});
L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',{maxZoom:20}).addTo(map);
var marker=null,markerEl=null;
function makeEl(){
  var d=document.createElement('div');
  d.style.cssText='width:28px;height:28px;border-radius:50% 50% 50% 0;background:linear-gradient(135deg,${BTN_START},${BTN_END});border:3px solid white;box-shadow:0 4px 16px rgba(99,102,241,.55);transform:rotate(-45deg)';
  markerEl=d; return d;
}
function dropPin(lat,lng,animate){
  if(marker){map.removeLayer(marker);}
  marker=L.marker([lat,lng],{
    icon:L.divIcon({html:makeEl(),iconSize:[28,28],iconAnchor:[14,28],className:''}),
    draggable:true
  }).addTo(map);
  if(animate&&markerEl){
    markerEl.classList.remove('drop-anim');
    void markerEl.offsetWidth;
    markerEl.classList.add('drop-anim');
  }
  marker.on('dragend',function(){
    var p=marker.getLatLng();
    postPin(p.lat,p.lng);
  });
  postPin(lat,lng);
}
function postPin(lat,lng){
  window.ReactNativeWebView.postMessage(JSON.stringify({type:'pin',lat:lat,lng:lng}));
}
function flyTo(lat,lng){
  map.flyTo([lat,lng],15,{duration:0.9});
  dropPin(lat,lng,true);
}
map.on('click',function(e){
  dropPin(e.latlng.lat,e.latlng.lng,true);
});
${hasPin ? `dropPin(${cLat},${cLng},false);` : ''}
</script>
</body></html>`;
};

// ── Component ─────────────────────────────────────────────────────────────────
export default function LocationPicker({
  visible, initialLat, initialLng, onClose, onConfirm,
}: LocationPickerProps) {
  const insets = useSafeAreaInsets();
  const { t }  = useLanguage();
  const webRef = useRef<WebView>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [mapKey, setMapKey] = useState(0);

  const [pinLat,      setPinLat]      = useState<number | null>(null);
  const [pinLng,      setPinLng]      = useState<number | null>(null);
  const [address,     setAddress]     = useState("");
  const [searchText,  setSearchText]  = useState("");
  const [suggestions, setSuggestions] = useState<NominatimResult[]>([]);
  const [searchLoad,  setSearchLoad]  = useState(false);
  const [revLoad,     setRevLoad]     = useState(false);

  // Reset state each time modal opens
  const handleShow = useCallback(() => {
    setPinLat(initialLat ?? null);
    setPinLng(initialLng ?? null);
    setAddress("");
    setSearchText("");
    setSuggestions([]);
    setMapKey(k => k + 1);
  }, [initialLat, initialLng]);

  // WebView → RN: pin dropped or dragged
  const onMessage = useCallback(async (e: any) => {
    try {
      const data = JSON.parse(e.nativeEvent.data);
      if (data.type !== "pin") return;
      const { lat, lng } = data;
      setPinLat(lat);
      setPinLng(lng);
      setSuggestions([]);
      // Reverse geocode to get human-readable address
      setRevLoad(true);
      try {
        const r = await fetch(
          `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
          { headers: { "Accept-Language": "en" } }
        );
        const json = await r.json();
        const a = json.address || {};
        const city    = a.city || a.town || a.village || a.hamlet || a.municipality || "";
        const area    = a.neighbourhood || a.suburb || a.road || a.county || "";
        let addr: string;
        if (area && city)       addr = `${area}, ${city}`;
        else if (city)          addr = city;
        else if (json.display_name) addr = json.display_name.split(",").slice(0, 3).join(",").trim();
        else                    addr = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
        setAddress(addr);
        setSearchText(addr);
      } catch {
        setAddress(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      } finally {
        setRevLoad(false);
      }
    } catch {}
  }, []);

  // Address search
  const onSearchChange = useCallback((text: string) => {
    setSearchText(text);
    if (debounce.current) clearTimeout(debounce.current);
    if (text.length < 3) { setSuggestions([]); return; }
    debounce.current = setTimeout(async () => {
      setSearchLoad(true);
      try {
        const r = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(text)}&format=json&limit=5`,
          { headers: { "Accept-Language": "en" } }
        );
        setSuggestions(await r.json());
      } catch { setSuggestions([]); }
      finally { setSearchLoad(false); }
    }, 500);
  }, []);

  const pickSuggestion = useCallback((item: NominatimResult) => {
    const lat = parseFloat(item.lat);
    const lng = parseFloat(item.lon);
    setPinLat(lat);
    setPinLng(lng);
    setAddress(item.display_name);
    setSearchText(item.display_name);
    setSuggestions([]);
    webRef.current?.injectJavaScript(`flyTo(${lat}, ${lng}); true;`);
  }, []);

  const handleConfirm = useCallback(() => {
    if (pinLat !== null && pinLng !== null) {
      onConfirm(pinLat, pinLng, address);
    }
  }, [pinLat, pinLng, address, onConfirm]);

  const canConfirm = pinLat !== null && pinLng !== null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      onShow={handleShow}
    >
      <View style={S.root}>
        {/* Full-screen map */}
        <WebView
          key={mapKey}
          ref={webRef}
          source={{ html: buildMapHtml(initialLat ?? null, initialLng ?? null) }}
          style={S.map}
          javaScriptEnabled
          scrollEnabled={false}
          onMessage={onMessage}
        />

        {/* ── Top header overlay ── */}
        <View style={[S.header, { paddingTop: insets.top + hp(1.2) }]}>
          <TouchableOpacity style={S.closeBtn} onPress={onClose} activeOpacity={0.8}>
            <MaterialCommunityIcons name="close" size={rs(20)} color="#1F2937" />
          </TouchableOpacity>
          <Text style={S.headerTitle}>{t("location_section")}</Text>
          <View style={S.headerSpacer} />
        </View>

        {/* ── Tap hint pill ── */}
        {!canConfirm && (
          <View style={S.hintPill}>
            <MaterialCommunityIcons name="gesture-tap" size={rs(14)} color={INDIGO} />
            <Text style={S.hintTxt}>{t("tap_map_hint")}</Text>
          </View>
        )}

        {/* ── Bottom sheet ── */}
        <View style={[S.sheet, { paddingBottom: insets.bottom + hp(1.5) }]}>
          <View style={S.handle} />

          {/* Search row */}
          <View style={S.searchRow}>
            <View style={S.searchWrap}>
              <MaterialCommunityIcons name="magnify" size={rs(18)} color="#818CF8" />
              <TextInput
                style={S.searchInput}
                placeholder={t("search_address_ph")}
                placeholderTextColor="#94A3B8"
                value={searchText}
                onChangeText={onSearchChange}
                returnKeyType="search"
              />
              {searchLoad
                ? <ActivityIndicator size="small" color="#818CF8" />
                : searchText.length > 0 && (
                    <TouchableOpacity onPress={() => { setSearchText(""); setSuggestions([]); }}>
                      <MaterialCommunityIcons name="close-circle" size={rs(16)} color="#C4C4D4" />
                    </TouchableOpacity>
                  )
              }
            </View>
          </View>

          {/* Suggestions */}
          {suggestions.length > 0 && (
            <View style={S.suggestBox}>
              <FlatList
                data={suggestions.slice(0, 5)}
                keyExtractor={item => item.place_id}
                scrollEnabled={false}
                ItemSeparatorComponent={() => <View style={S.suggestSep} />}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={S.suggestItem}
                    onPress={() => pickSuggestion(item)}
                    activeOpacity={0.7}
                  >
                    <MaterialCommunityIcons name="map-marker" size={rs(15)} color="#818CF8" />
                    <Text style={S.suggestTxt} numberOfLines={2}>{item.display_name}</Text>
                  </TouchableOpacity>
                )}
              />
            </View>
          )}

          {/* Selected address */}
          {canConfirm && (
            <View style={S.selectedRow}>
              {revLoad
                ? <ActivityIndicator size="small" color="#818CF8" />
                : (
                  <>
                    <View style={S.selectedDot}>
                      <MaterialCommunityIcons name="check" size={rs(11)} color="#fff" />
                    </View>
                    <Text style={S.selectedTxt} numberOfLines={2}>
                      {address || `${pinLat?.toFixed(5)}, ${pinLng?.toFixed(5)}`}
                    </Text>
                  </>
                )
              }
            </View>
          )}

          {/* Buttons */}
          <View style={S.btnRow}>
            <TouchableOpacity style={S.cancelBtn} onPress={onClose} activeOpacity={0.8}>
              <Text style={S.cancelTxt}>{t("cancel_btn")}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[S.confirmWrap, !canConfirm && S.confirmDisabled]}
              disabled={!canConfirm}
              onPress={handleConfirm}
              activeOpacity={0.88}
            >
              <LinearGradient
                colors={[BTN_START, BTN_END]}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                style={S.confirmBtn}
              >
                <MaterialCommunityIcons name="map-marker-check" size={rs(17)} color="#fff" />
                <Text style={S.confirmTxt}>{t("confirm_location")}</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F5F6FA" },
  map:  { flex: 1 },

  // Header
  header: {
    position: "absolute", top: 0, left: 0, right: 0,
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: wp(4), paddingBottom: hp(1.2),
  },
  closeBtn: {
    width: rs(40), height: rs(40), borderRadius: rs(14),
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center", justifyContent: "center",
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12, shadowRadius: 8, elevation: 4,
  },
  headerTitle: {
    flex: 1, textAlign: "center",
    fontSize: rs(16), fontWeight: "700", color: "#1F2937",
  },
  headerSpacer: { width: rs(40) },

  // Hint pill
  hintPill: {
    position: "absolute",
    top: hp(12),
    alignSelf: "center",
    flexDirection: "row", alignItems: "center", gap: wp(1.5),
    backgroundColor: "rgba(255,255,255,0.92)",
    paddingHorizontal: wp(4), paddingVertical: hp(0.8),
    borderRadius: 50,
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.10, shadowRadius: 8, elevation: 3,
  },
  hintTxt: { fontSize: rs(11.5), color: INDIGO, fontWeight: "600" },

  // Bottom sheet
  sheet: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    backgroundColor: "#fff",
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: wp(5), paddingTop: hp(0.8),
    shadowColor: "#000", shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.10, shadowRadius: 20, elevation: 20,
  },
  handle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: "#E5E7EB", alignSelf: "center",
    marginBottom: hp(1.8),
  },

  // Search
  searchRow: { marginBottom: hp(1) },
  searchWrap: {
    flexDirection: "row", alignItems: "center", gap: wp(2),
    backgroundColor: "#F8FAFC", borderWidth: 1.5, borderColor: "#E5E7EB",
    borderRadius: 14, paddingHorizontal: wp(3.5), paddingVertical: hp(1.4),
  },
  searchInput: { flex: 1, fontSize: rs(13.5), color: "#1F2937", padding: 0 },

  // Suggestions
  suggestBox: {
    backgroundColor: "#fff", borderRadius: 14,
    borderWidth: 1, borderColor: "#E5E7EB",
    overflow: "hidden", marginBottom: hp(1),
    shadowColor: "#000", shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08, shadowRadius: 10, elevation: 4,
  },
  suggestItem: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: wp(4), paddingVertical: hp(1.3), gap: wp(2.5),
  },
  suggestSep:  { height: 1, backgroundColor: "#F1F5F9" },
  suggestTxt:  { flex: 1, fontSize: rs(12.5), color: "#374151", lineHeight: rs(12.5) * 1.5 },

  // Selected address
  selectedRow: {
    flexDirection: "row", alignItems: "center", gap: wp(2),
    backgroundColor: "#F0FDF4", borderRadius: 12,
    paddingHorizontal: wp(3.5), paddingVertical: hp(1),
    marginBottom: hp(1.5),
  },
  selectedDot: {
    width: rs(20), height: rs(20), borderRadius: rs(10),
    backgroundColor: "#10B981", alignItems: "center", justifyContent: "center",
  },
  selectedTxt: { flex: 1, fontSize: rs(12), color: "#065F46", fontWeight: "500" },

  // Buttons row
  btnRow: { flexDirection: "row", gap: wp(3), marginTop: hp(0.5) },
  cancelBtn: {
    paddingHorizontal: wp(5), paddingVertical: hp(1.8),
    borderRadius: 14, borderWidth: 1.5, borderColor: "#E5E7EB",
    alignItems: "center", justifyContent: "center",
  },
  cancelTxt: { fontSize: rs(14), fontWeight: "600", color: "#6B7280" },

  confirmWrap: {
    flex: 1,
    shadowColor: BTN_END, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35, shadowRadius: 14, elevation: 8,
  },
  confirmDisabled: { opacity: 0.45, shadowOpacity: 0 },
  confirmBtn: {
    borderRadius: 14, flexDirection: "row", alignItems: "center",
    justifyContent: "center", paddingVertical: hp(1.8), gap: wp(2),
  },
  confirmTxt: { fontSize: rs(14), fontWeight: "700", color: "#fff" },
});
