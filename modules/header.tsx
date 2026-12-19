import { StatusPanel } from "@/components/StatusPanel";
import { confirm } from "@/modules/dialog";
import { type ProjectCommandResponse, rpcClient } from "@/utils/rpc-client";
import { isFeatureEnabled } from "@/utils/feature";
const form = L.form;
import type { Client } from "./client";

function notifyListenerResult(reply: ProjectCommandResponse, id: number) {
  if (reply?.id !== id || !reply.status)
    throw new Error(_("Project command was not acknowledged"));
  const state = reply.listener_status;
  const messages = {
    success: _("All local listeners started."),
    partial: _(
      "Only some local listeners started. Check project status for failed ports.",
    ),
    failed: _(
      "Local listeners failed to start. Check project status for failed ports.",
    ),
    disabled: _("Local listeners are stopped."),
    not_applicable: _("This project has no application listeners configured."),
  };
  const message =
    (state && messages[state]) ||
    _("Command acknowledged; this backend did not report a listener result.");
  L.ui.addNotification(
    null,
    <p>{message}</p>,
    state === "failed" ? "error" : state === "partial" ? "warning" : "info",
  );
}

export default function (
  s: LuCI.form.NamedSection,
  client: Client,
  tab_id: string,
) {
  {
    const o = s.taboption(tab_id, form.Flag, "enabled", _("Enable PortWeaver"));
    o.default = "1";
    o.rmempty = false;

    if (isFeatureEnabled("nftables_mode")) {
      const o = s.taboption(
        tab_id,
        form.Flag,
        "use_nftables",
        _("Use nftables"),
      );
      o.default = "1";
      o.rmempty = false;
      o.description = _(
        "Add nft rules directly to the nftables instead of adding uci entries to the OpenWrt firewall (fw4).",
      );
    }
  }
  {
    const o = s.taboption(
      tab_id,
      form.Value,
      "frp_config_root",
      _("External Configuration Root"),
    );
    o.rmempty = false;
    o.default = "/etc/portweaver";
    o.placeholder = "/etc/portweaver";
    o.description = _(
      "Trusted root for external FRP and Rathole configuration files. Use Save & Apply after changing this path before using file editor actions.",
    );
    o.validate = (_sectionId: string, value: unknown) => {
      const path = String(value || "");
      if (!path.startsWith("/") || path === "/")
        return _(
          "Configuration root must be an absolute directory other than /.",
        );
      return true;
    };
  }
  {
    const o = s.taboption(
      tab_id,
      form.DummyValue,
      "_runtime_status",
      _("Runtime Status"),
    );
    o.rawhtml = true;
    o.cfgvalue = () => {
      const panel = new StatusPanel();
      client.statusPanel = panel;
      return panel.render(
        client.globalStatus,
        client.frpStatus,
        client.projectStatuses,
        client.events,
        client.ddnsGlobalStatus,
      );
    };
  }

  const reload = s.taboption(
    tab_id,
    form.Button,
    "_reload_config",
    _("Reload Committed Configuration"),
  );
  reload.inputtitle = _("Reload");
  reload.description = _(
    "Ask the running service to reload the committed configuration. Pending LuCI changes are not applied.",
  );
  reload.onclick = async () => {
    await rpcClient
      .reloadConfig()
      .then((notice) => {
        L.ui.addNotification(null, <p>{notice.text}</p>, notice.level);
      })
      .catch((err: unknown) => {
        L.ui.addNotification(
          null,
          <p>{_("Failed to reload config: %s").format(String(err))}</p>,
          "error",
        );
      });
  };

  const restart = s.taboption(
    tab_id,
    form.Button,
    "_restart_service",
    _("Restart Service"),
  );
  restart.inputtitle = _("Restart");
  restart.description = _(
    "Restart PortWeaver using the committed configuration. Pending LuCI changes are not applied.",
  );
  restart.onclick = async () => {
    if (
      !(await confirm(
        _("Are you sure you want to restart PortWeaver service?"),
      ))
    ) {
      return;
    }

    try {
      const res = await L.fs.exec("/etc/init.d/portweaver", ["restart"]);
      if (res?.code !== 0) {
        throw new Error(
          res?.stderr || res?.stdout || _("Restart command failed"),
        );
      }
      L.ui.addNotification(
        null,
        <p>
          {_("Restart command completed; service readiness is not confirmed.")}
        </p>,
        "info",
      );
    } catch (err) {
      L.ui.addNotification(
        null,
        <p>
          {_("Failed to restart service: %s").format(
            err instanceof Error ? err.message : String(err),
          )}
        </p>,
        "error",
      );
    }
  };
  const runtimeToggle = async (section_id: string) => {
    const idx = client.getProjectIndex(section_id);
    if (idx < 0) {
      L.ui.addNotification(
        null,
        <p>{_("Could not determine project index")}</p>,
        "error",
      );
      return Promise.resolve();
    }
    const actionObj = client.actionContainers?.[section_id];
    if (actionObj?.toggleBtn) {
      actionObj.toggleBtn.disabled = true;
    }
    const status = client.getProjectStatus(section_id);
    const newEnabled = !status?.enabled;
    try {
      notifyListenerResult(await rpcClient.setEnabled(idx, newEnabled), idx);
      const fullStatus = await rpcClient.getFullStatus();
      if (fullStatus) {
        client.updateFromFullStatus(fullStatus);
      }
    } catch (err) {
      L.ui.addNotification(
        null,
        <p>
          {_("Failed to toggle runtime state: %s").format(
            (err as { message: string })?.message || String(err),
          )}
        </p>,
        "error",
      );
    } finally {
      if (actionObj?.toggleBtn) {
        actionObj.toggleBtn.disabled = false;
      }
    }
  };
  (window as any).portweaverToggle = runtimeToggle;
  const restartProject = async (section_id: string) => {
    const idx = client.getProjectIndex(section_id);
    if (idx < 0) {
      L.ui.addNotification(
        null,
        <p>{_("Could not determine project index")}</p>,
        "error",
      );
      return Promise.resolve();
    }
    const actionObj = client.actionContainers?.[section_id];
    if (actionObj?.restartBtn) {
      actionObj.restartBtn.disabled = true;
    }
    try {
      notifyListenerResult(await rpcClient.restartProject(idx), idx);
      const fullStatus = await rpcClient.getFullStatus();
      if (fullStatus) {
        client.updateFromFullStatus(fullStatus);
      }
    } catch (err) {
      L.ui.addNotification(
        null,
        <p>
          {_("Failed to restart project: %s").format(
            (err as { message: string })?.message || String(err),
          )}
        </p>,
        "error",
      );
    } finally {
      if (actionObj?.restartBtn) {
        actionObj.restartBtn.disabled = false;
      }
    }
  };
  (window as any).portweaverRestart = restartProject;
}
