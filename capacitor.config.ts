import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.unitycredit.member",
  appName: "tanstack_start_ts",
  webDir: "src/member-app/dist",

  server: {
    url: "https://unitycredit.in/member/login",
    cleartext: false,
  },
};

export default config;