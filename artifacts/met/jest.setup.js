jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("react-native-keyboard-controller", () => {
  const React = require("react");
  const { View } = require("react-native");
  const PassThroughView = ({ children, ...props }) =>
    React.createElement(View, props, children);

  return {
    KeyboardAvoidingView: PassThroughView,
    KeyboardAwareScrollView: PassThroughView,
    KeyboardProvider: ({ children }) => children,
  };
});
