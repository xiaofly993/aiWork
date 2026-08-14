import { ConfigProvider, App as AntdApp, theme } from "antd";
import { Home } from "./pages/Home";
import "@refinedev/antd/dist/reset.css";
import "./styles/app-shell.css";

const motherDuckTheme = {
  algorithm: theme.defaultAlgorithm,
  token: {
    colorPrimary: "#6FC2FF",
    colorSuccess: "#16AA98",
    colorWarning: "#FFDE00",
    colorError: "#FF7169",
    colorInfo: "#6FC2FF",
    colorBgBase: "#F4EFEA",
    colorBgContainer: "#FFFFFF",
    colorBgLayout: "#F4EFEA",
    colorText: "#2A2A2A",
    colorTextSecondary: "#7A7A7A",
    colorBorder: "#111111",
    borderRadius: 4,
    fontSize: 14,
    fontFamily: '"Sora", system-ui, sans-serif',
    fontSizeHeading1: 28,
    fontSizeHeading2: 22,
    fontSizeHeading3: 16,
    lineHeight: 1.55,
    lineHeightHeading: 1.25,
  },
  components: {
    Button: {
      borderRadius: 4,
      controlHeight: 40,
      fontSize: 13,
      fontWeight: 700,
      primaryShadow: "none",
    },
    Input: {
      borderRadius: 4,
      controlHeight: 40,
      fontSize: 14,
    },
    Card: {
      borderRadius: 8,
      boxShadow: "0 10px 30px rgba(0,0,0,0.06)",
    },
    Table: {
      borderRadius: 4,
      fontSize: 14,
      headerBg: "#F8F8F7",
      headerColor: "#2A2A2A",
      rowHoverBg: "#EBF9FF",
    },
    Tree: {
      fontSize: 13,
    },
    Tabs: {
      titleFontSize: 13,
    },
  },
};

function App() {
  return (
    <ConfigProvider theme={motherDuckTheme}>
      <AntdApp>
        <Home />
      </AntdApp>
    </ConfigProvider>
  );
}

export default App;
