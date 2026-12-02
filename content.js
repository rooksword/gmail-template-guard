(() => {
  "use strict";

  const DEFAULT_CHARS = "[]";
  const bypassButtons = new WeakSet();
  let blockedChars = DEFAULT_CHARS;
  let settingsLoaded = false;

  chrome.storage.sync.get({ blockedChars: DEFAULT_CHARS }, (settings) => {
    blockedChars = typeof settings.blockedChars === "string"
      ? settings.blockedChars
      : DEFAULT_CHARS;
    settingsLoaded = true;
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && changes.blockedChars) {
      blockedChars = changes.blockedChars.newValue || "";
      settingsLoaded = true;
    }
  });

  function isVisible(element) {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 &&
      getComputedStyle(element).visibility !== "hidden";
  }

  function getSubject(composeRoot) {
    const selectors = [
      'input[name="subjectbox"]',
      'input[aria-label="Subject"]',
      'input[placeholder="Subject"]',
      '[contenteditable="true"][aria-label="Subject"]'
    ];

    if (composeRoot) {
      for (const selector of selectors) {
        const field = composeRoot.querySelector(selector);
        if (field) return field.value ?? field.textContent ?? "";
      }
    }

    const fields = selectors.flatMap(selector =>
      Array.from(document.querySelectorAll(selector))
    ).filter(isVisible);

    if (fields.length === 1) {
      return fields[0].value ?? fields[0].textContent ?? "";
    }

    // If several drafts are open, use the subject field in the active compose.
    const active = document.activeElement;
    const activeCompose = active?.closest?.('[role="dialog"]');
    if (activeCompose) {
      for (const selector of selectors) {
        const field = activeCompose.querySelector(selector);
        if (field) return field.value ?? field.textContent ?? "";
      }
    }

    return "";
  }

  function findComposeRoot(element) {
    return element?.closest?.('[role="dialog"]') ||
      element?.closest?.('.M9') ||
      null;
  }

  function findSendButton(composeRoot) {
    const scope = composeRoot || document;
    const candidates = Array.from(scope.querySelectorAll(
      'div[role="button"], button, [role="button"]'
    ));
    return candidates.find(el => {
      const label = [
        el.getAttribute("aria-label"),
        el.getAttribute("data-tooltip"),
        el.getAttribute("data-tooltip-contained"),
        el.textContent
      ].filter(Boolean).join(" ").trim().toLowerCase();
      return isVisible(el) && (
        label === "send" ||
        label.startsWith("send ") ||
        label.includes("send (")
      );
    }) || null;
  }

  function matchingCharacters(subject) {
    return Array.from(new Set(Array.from(blockedChars).filter(char => subject.includes(char))));
  }

  function showWarning(subject, matches, onSendAnyway) {
    document.getElementById("gmail-subject-guard-overlay")?.remove();

    const overlay = document.createElement("div");
    overlay.id = "gmail-subject-guard-overlay";
    overlay.style.cssText = [
      "position:fixed", "inset:0", "z-index:2147483647",
      "background:rgba(0,0,0,.48)", "display:flex",
      "align-items:center", "justify-content:center",
      "font-family:Arial,sans-serif"
    ].join(";");

    const panel = document.createElement("div");
    panel.style.cssText = [
      "background:#fff", "color:#202124", "width:min(440px,calc(100vw - 36px))",
      "padding:24px", "border-radius:12px",
      "box-shadow:0 8px 32px rgba(0,0,0,.28)",
      "box-sizing:border-box"
    ].join(";");

    const heading = document.createElement("h2");
    heading.textContent = "Check your email subject";
    heading.style.cssText = "font-size:20px;margin:0 0 12px;font-weight:600";

    const message = document.createElement("p");
    message.textContent = `The subject still contains ${matches.map(c => `"${c}"`).join(", ")}. It may be an unreplaced template placeholder.`;
    message.style.cssText = "font-size:14px;line-height:1.5;margin:0 0 12px";

    const subjectPreview = document.createElement("div");
    subjectPreview.textContent = subject || "(empty subject)";
    subjectPreview.style.cssText = "font-size:13px;background:#f1f3f4;padding:10px;border-radius:6px;overflow-wrap:anywhere;margin-bottom:20px";

    const actions = document.createElement("div");
    actions.style.cssText = "display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap";

    const edit = document.createElement("button");
    edit.textContent = "Go back and edit";
    edit.style.cssText = buttonStyle(false);
    edit.addEventListener("click", () => overlay.remove());

    const send = document.createElement("button");
    send.textContent = "Send anyway";
    send.style.cssText = buttonStyle(true);
    send.addEventListener("click", () => {
      overlay.remove();
      onSendAnyway();
    });

    actions.append(edit, send);
    panel.append(heading, message, subjectPreview, actions);
    overlay.append(panel);
    overlay.addEventListener("click", event => {
      if (event.target === overlay) overlay.remove();
    });
    document.body.append(overlay);
    send.focus();
  }

  function buttonStyle(primary) {
    return [
      "border:0", "border-radius:6px", "padding:10px 16px",
      "font-size:14px", "font-weight:600", "cursor:pointer",
      primary ? "background:#1a73e8;color:white" : "background:#f1f3f4;color:#202124"
    ].join(";");
  }

  function shouldBlock(composeRoot) {
    if (!settingsLoaded) return false;
    const subject = getSubject(composeRoot);
    const matches = matchingCharacters(subject);
    return matches.length ? { subject, matches } : null;
  }

  document.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : event.target?.parentElement;
    const button = target?.closest?.('div[role="button"], button, [role="button"]');
    if (!button) return;

    if (bypassButtons.has(button)) {
      bypassButtons.delete(button);
      return;
    }

    const label = [
      button.getAttribute("aria-label"),
      button.getAttribute("data-tooltip"),
      button.getAttribute("data-tooltip-contained"),
      button.textContent
    ].filter(Boolean).join(" ").trim().toLowerCase();

    const isSend = label === "send" || label.startsWith("send ") || label.includes("send (");
    if (!isSend) return;

    const composeRoot = findComposeRoot(button);
    const problem = shouldBlock(composeRoot);
    if (!problem) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    showWarning(problem.subject, problem.matches, () => {
      bypassButtons.add(button);
      button.click();
    });
  }, true);

  document.addEventListener("keydown", event => {
    if (!(event.ctrlKey || event.metaKey) || event.key !== "Enter") return;

    const active = document.activeElement;
    const composeRoot = findComposeRoot(active);
    const problem = shouldBlock(composeRoot);
    if (!problem) return;

    const sendButton = findSendButton(composeRoot);
    if (!sendButton) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    showWarning(problem.subject, problem.matches, () => {
      bypassButtons.add(sendButton);
      sendButton.click();
    });
  }, true);
})();