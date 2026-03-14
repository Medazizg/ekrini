import { View, Text, TouchableOpacity, Image } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAuth } from "@/src/features/auth/AuthContext";
import { useLanguage } from "@/src/features/auth/LanguageContext";
import { useEffect, useState } from "react";

export default function EmailConfirmScreen() {
  const router = useRouter();
  const { email } = useLocalSearchParams();
  const { session } = useAuth();
  const { t, isRTL } = useLanguage();
  const [checking, setChecking] = useState(false);

  // If session becomes active (user confirmed email), go to home
  useEffect(() => {
    if (session) {
      router.replace("/(client)/home" as any);
    }
  }, [session]);

  return (
    <View className="flex-1 bg-white px-6 justify-center items-center">
      {/* Logo */}
      <View className="mb-8">
        <Text className="text-5xl font-bold text-primary text-center">
          Ekrini
        </Text>
      </View>

      {/* Email Icon */}
      <View className="bg-primary/10 rounded-full p-8 mb-8">
        <MaterialCommunityIcons
          name="email-check-outline"
          size={80}
          color="#2D6CDF"
        />
      </View>

      {/* Title */}
      <Text className="text-3xl font-bold text-gray-800 mb-3 text-center">
        {t("check_your_email")}
      </Text>

      {/* Description */}
      <Text className="text-gray-500 text-center text-lg mb-2 px-4">
        {t("confirmation_link_sent")}
      </Text>
      {email ? (
        <Text className="text-primary font-bold text-lg mb-8">{email}</Text>
      ) : (
        <Text className="text-primary font-bold text-lg mb-8">{t("your_email")}</Text>
      )}

      <Text className="text-gray-400 text-center text-base px-8 mb-10">
        {t("check_spam_folder")}
      </Text>

      {/* Divider */}
      <View className="flex-row items-center w-full mb-8">
        <View className="flex-1 h-px bg-gray-200" />
        <Text className="text-gray-400 mx-4 text-sm">{t("already_confirmed")}</Text>
        <View className="flex-1 h-px bg-gray-200" />
      </View>

      {/* Go to Login Button */}
      <TouchableOpacity
        onPress={() => router.replace("/(auth)/role-selection" as any)}
        className="bg-primary py-4 rounded-xl w-full shadow-lg mb-4"
      >
        <Text className="text-white text-center text-lg font-bold">
          {t("go_to_login")}
        </Text>
      </TouchableOpacity>

      {/* Back */}
      <TouchableOpacity
        onPress={() => router.replace("/(auth)/role-selection" as any)}
        className="py-3"
      >
        <Text className="text-gray-500 text-center">{t("back_to_role_selection")}</Text>
      </TouchableOpacity>
    </View>
  );
}
