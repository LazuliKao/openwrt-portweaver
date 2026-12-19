import { Client } from "./modules/client";
import type { FullStatusResponse, VersionResponse } from "./types/portweaver";
import frpc from "./modules/frpc";
import frps from "./modules/frps";
import rathole from "./modules/rathole";
import config from "./modules/config";
import header from "./modules/header";
import logs from "./modules/logs";
import ddns from "./modules/ddns";
import nftables from "./modules/nftables";
import eventLoops from "./modules/event-loops";
import about from "./modules/about";
import wol from "./modules/wol";
import { rpcClient } from "./utils/rpc-client";
import { setVersionInfo, isFeatureEnabled } from "./utils/feature";

const form = L.form;
const uci = L.uci;
type UnwrapPromise<T> = T extends Promise<infer R> ? R : T;
export class main extends L.view {
  override async load() {
    return Promise.all([
      uci.load("portweaver"),
      uci.load("firewall"),
      rpcClient
        .getFullStatus()
        .then((res: FullStatusResponse) => res || {})
        .catch((err: any) => {
          console.warn("ubus get_full_status failed:", err);
          return {} as FullStatusResponse;
        }),
      rpcClient
        .getVersion()
        .catch((err: unknown) => {
          console.warn("ubus get_version failed:", err);
          return null;
        })
        .then((res) => {
          const info = res?.version ? res : null;
          setVersionInfo(info);
          return info;
        }),
    ]);
  }

  override render(data: UnwrapPromise<ReturnType<typeof this.load>>) {
    const m = new form.Map(
      "portweaver",
      _("PortWeaver"),
      _("Port forwarding and NAT traversal configuration"),
    );
    const s = m.section(form.NamedSection, "global", "portweaver");
    s.anonymous = true;
    s.addremove = false;

    s.tab("settings", _("Global Settings"));
    s.tab("projects", _("Port Forwarding"));
    s.tab("event_loops", _("Event Loops"));
    const version = data[3] as VersionResponse | null;
    if (version?.rathole_client_mode)
      s.tab("rathole_client", _("Rathole Client"));
    if (version?.rathole_server_mode)
      s.tab("rathole_server", _("Rathole Server"));
    if (isFeatureEnabled("wol_mode")) {
      s.tab("wol", _("Wake-on-LAN"));
    }
    if (isFeatureEnabled("ddns_mode")) {
      s.tab("ddns", _("DDNS"));
    }
    if (isFeatureEnabled("frpc_mode")) {
      s.tab("frpc", _("FRP Tunnels"));
    }
    if (isFeatureEnabled("frps_mode")) {
      s.tab("frps", _("FRP Server"));
    }
    if (isFeatureEnabled("nftables_mode")) {
      s.tab("nftables", _("nftables"));
    }
    s.tab("logs", _("System Logs"));
    s.tab("about", _("About"));

    const fullStatus: FullStatusResponse = data[2] as FullStatusResponse;
    const versionInfo = data[3] as VersionResponse | null;
    const client = new Client(fullStatus);

    header(s, client, "settings");
    config(m, s, client, "projects");
    eventLoops(m, s, "event_loops");
    if (version?.rathole_client_mode) rathole(s, "client");
    if (version?.rathole_server_mode) rathole(s, "server");
    if (isFeatureEnabled("wol_mode")) {
      wol(m, s, "wol");
    }
    if (isFeatureEnabled("ddns_mode")) {
      ddns(m, s, "ddns");
    }
    if (isFeatureEnabled("frpc_mode")) {
      frpc(m, s, "frpc");
    }
    if (isFeatureEnabled("frps_mode")) {
      frps(m, s, "frps");
    }
    if (isFeatureEnabled("nftables_mode")) {
      nftables(m, s, "nftables");
    }
    logs(m, s, "logs");
    about(m, s, "about", versionInfo);

    return m.render();
  }
}
