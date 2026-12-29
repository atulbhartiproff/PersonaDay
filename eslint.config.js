const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    files: ['src/components/calendar/PersonaCalendar.tsx'],
    // Reanimated's shared values are intentionally assigned by the existing splash worklets.
    rules: { 'react-hooks/immutability': 'off' },
  },
]);
