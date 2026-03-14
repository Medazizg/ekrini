import { View, Text } from "react-native";
import { useLocalSearchParams } from "expo-router";

export default function PropertyDetailScreen() {
  const { id } = useLocalSearchParams();

  return (
    <View className="flex-1 bg-white items-center justify-center">
      <Text className="text-gray-400 text-lg">Property {id} - Coming Soon</Text>
    </View>
  );
}
