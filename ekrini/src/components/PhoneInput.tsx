import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  FlatList,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";

export type Country = {
  flag: string;
  name: string;
  code: string;
};

export const COUNTRIES: Country[] = [
  { flag: "🇹🇳", name: "Tunisia",       code: "+216" },
  { flag: "🇫🇷", name: "France",        code: "+33"  },
  { flag: "🇩🇿", name: "Algeria",       code: "+213" },
  { flag: "🇲🇦", name: "Morocco",       code: "+212" },
  { flag: "🇱🇾", name: "Libya",         code: "+218" },
  { flag: "🇩🇪", name: "Germany",       code: "+49"  },
  { flag: "🇮🇹", name: "Italy",         code: "+39"  },
  { flag: "🇧🇪", name: "Belgium",       code: "+32"  },
  { flag: "🇳🇱", name: "Netherlands",   code: "+31"  },
  { flag: "🇬🇧", name: "UK",            code: "+44"  },
  { flag: "🇺🇸", name: "USA",           code: "+1"   },
  { flag: "🇨🇦", name: "Canada",        code: "+1"   },
  { flag: "🇸🇦", name: "Saudi Arabia",  code: "+966" },
  { flag: "🇦🇪", name: "UAE",           code: "+971" },
  { flag: "🇶🇦", name: "Qatar",         code: "+974" },
];

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  isRTL?: boolean;
};

export default function PhoneInput({ value, onChangeText, isRTL = false }: Props) {
  const [selected, setSelected] = useState<Country>(COUNTRIES[0]);
  const [open, setOpen] = useState(false);

  return (
    <>
      <View
        className={`${isRTL ? "flex-row-reverse" : "flex-row"} items-center bg-gray-50 border border-gray-200 rounded-xl px-4 py-3`}
      >
        <MaterialCommunityIcons name="phone-outline" size={24} color="#9CA3AF" />

        {/* Country picker button */}
        <TouchableOpacity
          onPress={() => setOpen(true)}
          className={`${isRTL ? "mr-3 ml-1" : "ml-3 mr-1"} flex-row items-center border-r border-gray-300 pr-3`}
        >
          <Text className="text-xl">{selected.flag}</Text>
          <Text className="text-gray-700 font-semibold text-base mx-1">{selected.code}</Text>
          <MaterialCommunityIcons name="chevron-down" size={16} color="#9CA3AF" />
        </TouchableOpacity>

        {/* Number input */}
        <TextInput
          placeholder="XX XXX XXX"
          value={value}
          onChangeText={onChangeText}
          keyboardType="phone-pad"
          className={`flex-1 ml-2 text-gray-800 text-base ${isRTL ? "text-right" : ""}`}
        />
      </View>

      {/* Country picker modal */}
      <Modal visible={open} animationType="slide" transparent>
        <View className="flex-1 justify-end bg-black/40">
          <SafeAreaView className="bg-white rounded-t-3xl">
            {/* Handle */}
            <View className="items-center pt-3 pb-2">
              <View className="w-10 h-1 bg-gray-300 rounded-full" />
            </View>

            {/* Title + close */}
            <View className="flex-row items-center justify-between px-5 pb-3 border-b border-gray-100">
              <Text className="text-lg font-bold text-gray-800">Select Country</Text>
              <TouchableOpacity onPress={() => setOpen(false)}>
                <MaterialCommunityIcons name="close" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <FlatList
              data={COUNTRIES}
              keyExtractor={(item) => item.name + item.code}
              style={{ maxHeight: 380 }}
              renderItem={({ item }) => (
                <TouchableOpacity
                  onPress={() => { setSelected(item); setOpen(false); }}
                  className={`flex-row items-center px-5 py-3.5 ${
                    selected.name === item.name && selected.code === item.code
                      ? "bg-primary/5"
                      : ""
                  }`}
                >
                  <Text className="text-2xl mr-3">{item.flag}</Text>
                  <Text className="flex-1 text-gray-800 text-base">{item.name}</Text>
                  <Text className="text-gray-500 font-semibold">{item.code}</Text>
                  {selected.name === item.name && selected.code === item.code && (
                    <MaterialCommunityIcons name="check" size={20} color="#2D6CDF" style={{ marginLeft: 8 }} />
                  )}
                </TouchableOpacity>
              )}
              ItemSeparatorComponent={() => <View className="h-px bg-gray-100 mx-5" />}
            />

            <View className="h-4" />
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
}
