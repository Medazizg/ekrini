import { Image, View } from "react-native";

/**
 * Brand identity logo shown across all app pages.
 * Displays in a clean white circle that pops on any background.
 */
export default function AppLogo({ size = 48 }: { size?: number }) {
  const inner = size * 1.3;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: "#ffffff",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        shadowColor: "#1E3A8A",
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.25,
        shadowRadius: 6,
        elevation: 6,
      }}
    >
      <Image
        source={require("@/assets/images/icon.png")}
        style={{ width: inner, height: inner }}
        resizeMode="cover"
      />
    </View>
  );
}
