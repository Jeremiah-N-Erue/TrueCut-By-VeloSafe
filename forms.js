/* ============================================================
   TrueCut by VeloSafe — waitlist forms
   ------------------------------------------------------------
   Every form marked [data-waitlist] posts to Supabase:
     POST {SUPABASE_URL}/rest/v1/waitlist
     body { email, role, source, consent }

   201 -> saved           409 -> already on the list
   anything else           -> friendly retry, nothing pretended.
   No success is ever shown for a request that did not save.
   ============================================================ */
(function () {
  "use strict";

  var cfg = window.TRUECUT_CONFIG || {};
  var endpoint = String(cfg.SUPABASE_URL || "").replace(/\/+$/, "") + "/rest/v1/waitlist";
  var contact = cfg.CONTACT_EMAIL || "";

  var MESSAGES = {
    sending: "Sending…",
    success: {
      customer: "You’re on the list. We’ll email you when your invite is ready.",
      salon: "You’re on the verified salon list. We’ll contact you about verification.",
      investor: "Request received. We’ll send the investor deck to that address."
    },
    duplicate: "You’re already on the list — nothing else to do.",
    invalidEmail: "Please enter a valid email address.",
    consent: "Please agree to the Privacy Policy to continue.",
    blocked: "This submission was blocked. If that is a mistake, email " + contact + ".",
    network: "We couldn’t reach the server, so nothing was saved. Please try again.",
    server: "Something went wrong and nothing was saved. Please try again" +
      (contact ? " or email " + contact : "") + "."
  };

  function utmSource() {
    try {
      var params = new URLSearchParams(window.location.search);
      var utm = params.get("utm_source");
      return utm ? String(utm).trim() : "";
    } catch (err) {
      return "";
    }
  }

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || "").trim());
  }

  function setStatus(status, kind, text) {
    if (!status) return;
    status.textContent = text;
    status.classList.remove("is-ok", "is-error", "is-busy");
    if (kind) status.classList.add("is-" + kind);
    // errors interrupt, successes announce politely
    status.setAttribute("role", kind === "error" ? "alert" : "status");
    status.setAttribute("aria-live", kind === "error" ? "assertive" : "polite");
  }

  function markField(input, invalid) {
    if (!input) return;
    if (invalid) {
      input.setAttribute("aria-invalid", "true");
      input.classList.add("is-invalid");
    } else {
      input.removeAttribute("aria-invalid");
      input.classList.remove("is-invalid");
    }
  }

  function init(form) {
    if (form.dataset.formReady === "1") return;
    form.dataset.formReady = "1";

    var email = form.querySelector('input[type="email"]');
    var consent = form.querySelector('input[name="consent"]');
    var honey = form.querySelector('input[name="company_website"]');
    var button = form.querySelector('button[type="submit"]');
    var status = form.querySelector("[data-form-status]");
    var label = button ? button.innerHTML : "";
    var role = form.dataset.role || "customer";
    var busy = false;
    var succeeded = false;

    if (email) {
      email.addEventListener("input", function () {
        markField(email, false);
        if (status && status.classList.contains("is-error")) setStatus(status, "", "");
      });
    }
    if (consent) {
      consent.addEventListener("change", function () {
        if (status && status.classList.contains("is-error")) setStatus(status, "", "");
      });
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (busy) return;

      // honeypot: a real person never fills a field they cannot see
      if (honey && String(honey.value || "").trim() !== "") {
        setStatus(status, "error", MESSAGES.blocked);
        return;
      }

      if (!email || !isValidEmail(email.value)) {
        markField(email, true);
        setStatus(status, "error", MESSAGES.invalidEmail);
        if (email) email.focus();
        return;
      }
      markField(email, false);

      if (consent && !consent.checked) {
        setStatus(status, "error", MESSAGES.consent);
        consent.focus();
        return;
      }

      var payload = {
        email: String(email.value).trim().toLowerCase(),
        role: role,
        source: (utmSource() || form.dataset.source || "site").slice(0, 120),
        consent: true
      };

      busy = true;
      if (button) {
        button.disabled = true;
        button.setAttribute("aria-disabled", "true");
        button.textContent = MESSAGES.sending;
      }
      form.setAttribute("aria-busy", "true");
      setStatus(status, "busy", MESSAGES.sending);

      fetch(endpoint, {
        method: "POST",
        headers: {
          apikey: cfg.SUPABASE_PUBLISHABLE_KEY,
          Authorization: "Bearer " + cfg.SUPABASE_PUBLISHABLE_KEY,
          "Content-Type": "application/json",
          Prefer: "return=minimal"
        },
        body: JSON.stringify(payload)
      })
        .then(function (response) {
          if (response.status === 201) {
            succeed(MESSAGES.success[role] || MESSAGES.success.customer);
            return;
          }
          if (response.status === 409) {
            succeed(MESSAGES.duplicate);
            return;
          }
          throw new Error("http " + response.status);
        })
        .catch(function (err) {
          var offline = err && /Failed to fetch|NetworkError|load failed/i.test(String(err.message));
          setStatus(status, "error", offline ? MESSAGES.network : MESSAGES.server);
        })
        .then(function () {
          busy = false;
          form.removeAttribute("aria-busy");
          if (button && !succeeded) {
            button.disabled = false;
            button.removeAttribute("aria-disabled");
            button.innerHTML = label;
          }
        });
    });

    function succeed(message) {
      succeeded = true;
      setStatus(status, "ok", message);
      form.reset();
      // keep the form in the DOM for keyboard/screen-reader continuity,
      // but make it clear the job is done and stop double submits
      var fields = form.querySelectorAll("input, button");
      Array.prototype.forEach.call(fields, function (el) {
        if (el.type === "hidden") return;
        el.disabled = true;
      });
      form.classList.add("is-sent");
      if (status) {
        status.setAttribute("tabindex", "-1");
        status.focus({ preventScroll: true });
      }
    }
  }

  function boot() {
    var forms = document.querySelectorAll("form[data-waitlist]");
    Array.prototype.forEach.call(forms, init);

    // contact address: one value in config.js drives the site and both policies
    Array.prototype.forEach.call(document.querySelectorAll("[data-contact-email]"), function (node) {
      if (!contact) return;
      if (node.tagName === "A") {
        node.href = "mailto:" + contact;
        node.textContent = contact;
      } else {
        node.textContent = contact;
      }
    });

    // founder LinkedIn: stays invisible until FOUNDER_LINKEDIN holds a real URL
    var linkedin = String(cfg.FOUNDER_LINKEDIN || "").trim();
    Array.prototype.forEach.call(document.querySelectorAll("[data-founder-linkedin]"), function (node) {
      if (!/^https?:\/\//i.test(linkedin)) {
        node.hidden = true;
        node.removeAttribute("href");
        return;
      }
      node.href = linkedin;
      node.target = "_blank";
      node.rel = "noopener noreferrer";
      node.hidden = false;
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
