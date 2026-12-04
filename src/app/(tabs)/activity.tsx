import { View, StyleSheet } from "react-native";

import PersonaCalendar from "../../components/calendar/PersonaCalendar";

export default function ActivityScreen() {
  return (
    <View style={styles.container}>
      <PersonaCalendar
        initialDate={new Date()}
        debug={true}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: "#181925",
  },
});
