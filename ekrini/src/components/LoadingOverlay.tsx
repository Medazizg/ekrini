import { View, Modal } from "react-native";
import { Image } from "expo-image";

type Props = {
  visible: boolean;
};

export default function LoadingOverlay({ visible }: Props) {
  if (!visible) return null;

  return (
    <Modal transparent={false} animationType="fade" visible={visible}>
      <View style={{ flex: 1, backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center" }}>
        <Image
          source={require("@/assets/images/loding.gif")}
          style={{ width: 180, height: 180 }}
          contentFit="contain"
        />
      </View>
    </Modal>
  );
}
