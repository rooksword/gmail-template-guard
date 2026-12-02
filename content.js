(() =>
  {
      "use strict";
  
      const DEFAULT_CHARS = "[]";
      const bypassButtons = new WeakSet();
      let blockedChars = DEFAULT_CHARS;
      let settingsLoaded = false;
  
      chrome.storage.sync.get(
      {
          blockedChars: DEFAULT_CHARS
      }, (settings) =>
      {
          blockedChars = typeof settings.blockedChars === "string" ?
              settings.blockedChars :
              DEFAULT_CHARS;
          settingsLoaded = true;
      });
  
      chrome.storage.onChanged.addListener((changes, area) =>
      {
          if (area === "sync" && changes.blockedChars)
          {
              blockedChars = changes.blockedChars.newValue || "";
              settingsLoaded = true;
          }
      });
  
      function isVisible(element)
      {
          if (!element) return false;
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 &&
              getComputedStyle(element).visibility !== "hidden";
      }
  
      function getSubject(composeRoot)
      {
          const selectors = [
              'input[name="subjectbox"]',
              'input[aria-label="Subject"]',
              'input[placeholder="Subject"]',
              '[contenteditable="true"][aria-label="Subject"]'
          ];
  
          if (composeRoot)
          {
              for (const selector of selectors)
              {
                  const field = composeRoot.querySelector(selector);
                  if (field) return field.value ?? field.textContent ?? "";
              }
          }
  
          const fields = selectors.flatMap(selector =>
              Array.from(document.querySelectorAll(selector))
          ).filter(isVisible);
  
          if (fields.length === 1)
          {
              return fields[0].value ?? fields[0].textContent ?? "";
          }
  
          // If several drafts are open, use the subject field in the active compose.
          const active = document.activeElement;
          const activeCompose = active?.closest?.('[role="dialog"]');
          if (activeCompose)
          {
              for (const selector of selectors)
              {
                  const field = activeCompose.querySelector(selector);
                  if (field) return field.value ?? field.textContent ?? "";
              }
          }
  
          return "";
      }
  
      function GetBodyElement(_composeRoot)
      {
          const _scope = _composeRoot || document;
  
          const _selectors = [
              '[aria-label="Message Body"][contenteditable="true"]',
              '[role="textbox"][contenteditable="true"]',
              'div[contenteditable="true"].Am.Al.editable',
              '[g_editable="true"][contenteditable="true"]'
          ];
  
          for (const _selector of _selectors)
          {
              const _element = _scope.querySelector(_selector);
  
              if (_element && isVisible(_element))
              {
                  return _element;
              }
          }
  
          return null;
      }
  
      function HighlightBody(_bodyElement)
      {
          if (!_bodyElement || !blockedChars.length) return 0;
  
          const _ranges = [];
          let _count = 0;
  
          const _walker = document.createTreeWalker(
              _bodyElement,
              NodeFilter.SHOW_TEXT
          );
  
          let _node;
  
          while (_node = _walker.nextNode())
          {
              for (let _i = 0; _i < _node.textContent.length; _i++)
              {
                  if (blockedChars.includes(_node.textContent[_i]))
                  {
                      const _range = document.createRange();
  
                      _range.setStart(_node, _i);
                      _range.setEnd(_node, _i + 1);
  
                      _ranges.push(_range);
                      _count++;
                  }
              }
          }
  
          CSS.highlights.delete("gmail-guard");
  
          if (_ranges.length)
          {
              const _style = document.getElementById("gmail-guard-style") ||
                  document.createElement("style");
  
              _style.id = "gmail-guard-style";
              _style.textContent = `
            ::highlight(gmail-guard) {
                background-color: yellow;
                color: black;
            }
        `;
  
              document.head.appendChild(_style);
  
              CSS.highlights.set(
                  "gmail-guard",
                  new Highlight(..._ranges)
              );
          }
  
          return _count;
      }
  
      function findComposeRoot(element)
      {
          return element?.closest?.('[role="dialog"]') ||
              element?.closest?.('.M9') ||
              null;
      }
  
      function findSendButton(composeRoot)
      {
          const scope = composeRoot || document;
          const candidates = Array.from(scope.querySelectorAll(
              'div[role="button"], button, [role="button"]'
          ));
          return candidates.find(el =>
          {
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
  
      function matchingCharacters(subject)
      {
          return Array.from(new Set(Array.from(blockedChars).filter(char => subject.includes(char))));
      }
  
      function showWarning(subject, matches, bodyMatches, onSendAnyway)
      {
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
          message.textContent = matches.length ?
              `The subject still contains ${matches.map(c => `"${c}"`).join(", ")}. It may be an unreplaced placeholder.` :
              "Possible unreplaced placeholders found in the message body.";
          message.style.cssText = "font-size:14px;line-height:1.5;margin:0 0 12px";
  
          if (bodyMatches)
          {
              message.textContent += `\nMessage body: ${bodyMatches} offending characters`;
          }
  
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
          send.addEventListener("click", () =>
          {
              overlay.remove();
              onSendAnyway();
          });
  
          actions.append(edit, send);
          panel.append(heading, message, subjectPreview, actions);
          overlay.append(panel);
          overlay.addEventListener("click", event =>
          {
              if (event.target === overlay) overlay.remove();
          });
          document.body.append(overlay);
          send.focus();
  
      }
  
      function buttonStyle(primary)
      {
          return [
              "border:0", "border-radius:6px", "padding:10px 16px",
              "font-size:14px", "font-weight:600", "cursor:pointer",
              primary ? "background:#1a73e8;color:white" : "background:#f1f3f4;color:#202124"
          ].join(";");
      }
  
      function shouldBlock(composeRoot)
      {
          if (!settingsLoaded) return null;
  
          const _subject = getSubject(composeRoot);
          const _matches = matchingCharacters(_subject);
  
          const _body = GetBodyElement(composeRoot);
          const _bodyMatches = HighlightBody(_body);
  
          if (!_matches.length && !_bodyMatches) return null;
  
          return {
              subject: _subject,
              matches: _matches,
              bodyMatches: _bodyMatches
          };
      }
  
      function HighlightSubject(_subjectElement)
      {
          if (!_subjectElement) return;
  
          const _subject = _subjectElement.value;
          const _matches = matchingCharacters(_subject);
  
          document.getElementById("gmail-subject-highlight")?.remove();
  
          if (!_matches.length) return;
  
          const _rect = _subjectElement.getBoundingClientRect();
          const _style = getComputedStyle(_subjectElement);
  
          const _overlay = document.createElement("div");
          _overlay.id = "gmail-subject-highlight";
  
          _overlay.style.cssText = `
        position: fixed;
        left: ${_rect.left}px;
        top: ${_rect.top}px;
        width: ${_rect.width}px;
        height: ${_rect.height}px;
        pointer-events: none;
        overflow: hidden;
        white-space: pre;
        box-sizing: border-box;
        padding: ${_style.padding};
        font: ${_style.font};
        letter-spacing: ${_style.letterSpacing};
        z-index: 10000;
        color: transparent;
    `;
  
          let _html = "";
  
          for (const _char of _subject)
          {
              if (blockedChars.includes(_char))
              {
                  _html += `<span style="background:yellow;color:black">${_char}</span>`;
              }
              else
              {
                  _html += `<span>${_char}</span>`;
              }
          }
  
          _overlay.innerHTML = _html;
  
          document.body.appendChild(_overlay);
      }
  
      document.addEventListener("click", event =>
      {
          const target = event.target instanceof Element ? event.target : event.target?.parentElement;
          const button = target?.closest?.('div[role="button"], button, [role="button"]');
          if (!button) return;
  
          if (bypassButtons.has(button))
          {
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
  
          const _subject = getSubject(composeRoot);
          const _subjectElement = composeRoot?.querySelector('input[name="subjectbox"]');
          HighlightSubject(_subjectElement);
          const _subjectMatches = matchingCharacters(_subject);
  
          const _body = GetBodyElement(composeRoot);
          const _bodyMatches = HighlightBody(_body);
  
          if (!_subjectMatches.length && !_bodyMatches) return;
  
          const problem = {
              subject: _subject,
              matches: _subjectMatches,
              bodyMatches: _bodyMatches
          };
  
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
  
          showWarning(problem.subject, problem.matches, problem.bodyMatches, () =>
          {
              bypassButtons.add(button);
              button.click();
          });
      }, true);
  
      document.addEventListener("keydown", event =>
      {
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
  
          showWarning(problem.subject, problem.matches, problem.bodyMatches, () =>
          {
              bypassButtons.add(sendButton);
              sendButton.click();
          });
      }, true);
  })();
  
  document.addEventListener("input", event =>
  {
      if (
          event.target.matches('[contenteditable="true"]') ||
          event.target.matches('input[name="subjectbox"]')
      )
      {
          CSS.highlights.delete("gmail-guard");
      }
  }, true);