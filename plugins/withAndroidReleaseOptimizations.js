const { withGradleProperties } = require('expo/config-plugins');

function upsertGradleProperty(properties, key, value) {
  const existingIndex = properties.findIndex(
    (item) => item.type === 'property' && item.key === key
  );
  if (existingIndex >= 0) {
    properties[existingIndex].value = value;
  } else {
    properties.push({ type: 'property', key, value });
  }
}

/**
 * Enables R8 code and resource shrinking on Android release builds and optionally
 * restricts ABIs to arm64-v8a when SONORA_ARM64_ONLY=1 for lean sideloaded APKs.
 */
module.exports = function withAndroidReleaseOptimizations(config) {
  return withGradleProperties(config, (modConfig) => {
    upsertGradleProperty(modConfig.modResults, 'android.enableMinifyInReleaseBuilds', 'true');
    upsertGradleProperty(modConfig.modResults, 'android.enableShrinkResourcesInReleaseBuilds', 'true');

    if (process.env.SONORA_ARM64_ONLY === '1') {
      upsertGradleProperty(modConfig.modResults, 'reactNativeArchitectures', 'arm64-v8a');
    }

    return modConfig;
  });
};
