(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const say = (arabic, english) => document.documentElement.lang === "ar" ? arabic : english;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const status = (id, message, error = false) => {
    const node = byId(id);
    if (node) {
      node.textContent = message;
      node.dataset.state = error ? "error" : "ok";
    }
  };
  async function api(path, options = {}) {
    const response = await fetch(`/api${path}`, {
      ...options,
      headers: { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers }
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
    return payload;
  }

  const list = byId("room-list");
  if (!list) return;

  let activeRoom = null;
  let latestMessage = 0;
  let polling = false;
  let moderatorToken = "";
  let moderatorName = "";
  const seenMessages = new Set();
  const messages = byId("room-messages");

  function drawMessage(message) {
    if (seenMessages.has(message.id)) return;
    seenMessages.add(message.id);
    const card = document.createElement("article");
    card.className = "message-card";
    card.dataset.messageId = message.id;
    card.innerHTML = `<small>${esc(message.author)} · ${esc(new Date(message.created_at).toLocaleString())}</small><p>${esc(message.body)}</p>${moderatorToken ? `<button class="button outline" type="button" data-delete-message>${say("حذف الرسالة","Remove message")}</button>` : ""}`;
    messages.append(card);
    latestMessage = Math.max(latestMessage, Number(message.id));
    messages.scrollTop = messages.scrollHeight;
  }

  async function loadMessages() {
    if (!activeRoom || polling) return;
    polling = true;
    try {
      const data = await api(`/rooms/${encodeURIComponent(activeRoom.id)}/messages?after=${latestMessage}`);
      data.messages.forEach(drawMessage);
    } catch (error) {
      status("message-status", error.message, true);
    } finally {
      polling = false;
    }
  }

  async function openRoom(room) {
    activeRoom = room;
    latestMessage = 0;
    seenMessages.clear();
    messages.replaceChildren();
    byId("active-room-title").textContent = room.title;
    document.querySelectorAll(".room-choice").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.roomId === room.id));
    });
    await loadMessages();
  }

  async function loadRooms() {
    try {
      const data = await api("/rooms");
      list.replaceChildren();
      if (!data.rooms.length) {
        list.textContent = say("لا توجد غرف بعد. يمكن للمحررين إنشاء أول غرفة بعد نشر الخدمة.","No rooms yet. Editors can create the first room after deployment.");
        return;
      }
      data.rooms.forEach(room => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "room-choice";
        button.dataset.roomId = room.id;
        button.setAttribute("aria-pressed", "false");
        button.innerHTML = `<b>${esc(room.title)}</b><span>${esc(room.description)}</span><small>${Number(room.message_count) || 0} ${say("رسالة","messages")}</small>`;
        button.addEventListener("click", () => openRoom(room));
        list.append(button);
      });
      if (!activeRoom) await openRoom(data.rooms[0]);
    } catch (error) {
      list.textContent = say(`غرف النقاش غير متاحة: ${error.message}. انشر Cloudflare Worker وطبّق ترحيل D1 إذا لم تكن الخدمة معدّة.`,`Shared rooms are unavailable: ${error.message}. Deploy the Cloudflare Worker and apply its D1 migration if this service is not configured.`);
    }
  }

  byId("message-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (!activeRoom) {
      status("message-status", say("اختر غرفة نقاش أولًا.","Choose a discussion room first."), true);
      return;
    }
    const form = new FormData(event.currentTarget);
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      const data = await api(`/rooms/${encodeURIComponent(activeRoom.id)}/messages`, {
        method: "POST",
        body: JSON.stringify({ author: form.get("author"), body: form.get("body") })
      });
      drawMessage(data.message);
      event.currentTarget.elements.body.value = "";
      status("message-status", say("نُشرت الرسالة في الغرفة العامة.","Message posted to this public room."));
    } catch (error) {
      status("message-status", error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  byId("research-submit-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const submission = Object.fromEntries(form.entries());
    try {
      const source = new URL(submission.source_url);
      if (!["http:", "https:"].includes(source.protocol)) throw new Error(say("استخدم رابط مصدر عام يبدأ بـ HTTP أو HTTPS.","Use a public HTTP or HTTPS source URL."));
      submission.source_url = source.href;
    } catch (error) {
      status("submission-status", error.message || say("أدخل رابط مصدر صحيحًا.","Enter a valid source URL."), true);
      return;
    }
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      const result = await api("/submissions", { method: "POST", body: JSON.stringify(submission) });
      status("submission-status", say(`أُرسل للمراجعة البشرية (${result.submission.id}). يتحقق المساعد من البيانات الوصفية فقط.`,`Submitted for human review (${result.submission.id}). The assistant checks metadata only.`));
      event.currentTarget.reset();
    } catch (error) {
      status("submission-status", error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  byId("suggest-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const submission = {
      title: form.get("title"),
      url: form.get("url"),
      type: form.get("type"),
      description: form.get("note")
    };
    try {
      const source = new URL(submission.url);
      if (source.protocol !== "https:" || source.username || source.password) {
        throw new Error(say("استخدم رابط HTTPS عامًا بدون بيانات دخول.","Use a public HTTPS URL without embedded credentials."));
      }
      submission.url = source.href;
    } catch (error) {
      status("suggest-status", error.message || say("أدخل رابط مصدر صحيحًا.","Enter a valid source URL."), true);
      return;
    }
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      const result = await api("/resource-submissions", { method: "POST", body: JSON.stringify(submission) });
      status("suggest-status", say(`أُرسل المصدر للمراجعة البشرية (${result.submission.id}). الفحوص الآلية لا تتحقق من الترخيص أو الجودة.`,`Source submitted for human review (${result.submission.id}). Automated checks do not verify licensing or quality.`));
      event.currentTarget.reset();
    } catch (error) {
      status("suggest-status", error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  function reviewCard(item) {
    const report = item.agent_report || {};
    const translatedChecks = { "Title provided": "العنوان متوفر", "Author details provided": "بيانات المؤلفين متوفرة", "DOI provided": "معرّف DOI متوفر", "Description provided": "الوصف متوفر", "Secure source URL": "رابط المصدر آمن" };
    const checks = (report.checks || []).map(check => `<li>${esc(say(translatedChecks[check.label] || check.label, check.label))}: ${check.passed ? say("مكتمل","passed") : say("يحتاج مراجعة","needs attention")}</li>`).join("");
    return `<article class="review-card" data-submission-id="${esc(item.id)}"><h3>${esc(item.title)}</h3><p>${esc(item.authors)}${item.doi ? ` · DOI ${esc(item.doi)}` : ""}</p><p>${esc(item.abstract)}</p><a href="${esc(item.source_url)}" target="_blank" rel="noopener noreferrer">${say("فتح المصدر الأصلي ↗","Open original source ↗")}</a><p><b>${say("مساعد البيانات الوصفية","Metadata assistant")} (${Number(report.completeness ?? 0)}% ${say("اكتمال","complete")})</b></p><ul>${checks}</ul><p>${say("الفحوص الآلية ليست مراجعة علمية. تحقق أن المادة متاحة مجانًا من المصدر الأصلي وأن الرابط قانوني.","Automated checks are not a scientific review. Verify that the material is freely accessible from its original source and that linking to it is lawful.")}</p><label class="resource-review-confirm"><input type="checkbox" data-free-access-confirmation> ${say("أؤكد أنني تحققت من الإتاحة المجانية ومشروعية الرابط.","I confirm I checked free access and lawful linking.")}</label><label>${say("ملاحظة المراجع","Reviewer note")}<textarea data-review-note maxlength="1000" rows="2"></textarea></label><label>${say("سبب الرفض (إلزامي عند الرفض)","Rejection reason (required when rejecting)")}<textarea data-rejection-reason maxlength="1000" rows="2"></textarea></label><div class="review-actions"><button class="button primary" type="button" data-decision="approved">${say("اعتماد البحث المجاني","Approve free research record")}</button><button class="button outline" type="button" data-decision="rejected">${say("رفض","Reject")}</button></div></article>`;
  }

  async function loadQueue() {
    try {
      const data = await api("/admin/submissions", { headers: { Authorization: `Bearer ${moderatorToken}` } });
      byId("review-queue").innerHTML = data.submissions.map(reviewCard).join("") || `<p>${say("لا توجد أبحاث تنتظر المراجعة.","No submissions are waiting for review.")}</p>`;
      status("review-status", say(`${data.submissions.length} أبحاث بانتظار المراجعة البشرية.`,`${data.submissions.length} submissions awaiting human review.`));
    } catch (error) {
      status("review-status", error.message, true);
    }
  }

  function resourceReviewCard(item) {
    const report = item.agent_report || {};
    const labels = {
      "Resource title provided": ["العنوان موجود","Resource title provided"],
      "HTTPS link provided": ["رابط HTTPS موجود","HTTPS link provided"],
      "Supported resource type": ["نوع المصدر مدعوم","Supported resource type"],
      "Description provided": ["الوصف موجود","Description provided"]
    };
    const checks = (report.checks || []).map(check => {
      const label = labels[check.label] || [check.label, check.label];
      return `<li>${esc(say(label[0], label[1]))}: ${check.passed ? say("مكتمل","passed") : say("يحتاج مراجعة","needs attention")}</li>`;
    }).join("");
    return `<article class="review-card" data-resource-submission-id="${esc(item.id)}"><h3>${esc(item.title)}</h3><p>${esc(item.kind)} · ${esc(item.description)}</p><a href="${esc(item.source_url)}" target="_blank" rel="noopener noreferrer">${say("فتح المصدر المرشح ↗","Open proposed source ↗")}</a><p><b>${say("فحوص آلية للبيانات فقط","Automated metadata checks only")} (${Number(report.completeness ?? 0)}%)</b></p><ul>${checks}</ul><p>${say("تحقق بنفسك أن المادة متاحة مجانًا من المصدر الأصلي، وأن الرابط قانوني. الفحوص الآلية لا تثبت ذلك ولا تقيّم الجودة التعليمية.","Verify that the material is freely accessible from its original source and that linking to it is lawful. Automated checks cannot confirm this or assess educational quality.")}</p><label class="resource-review-confirm"><input type="checkbox" data-free-access-confirmation> ${say("أؤكد أنني تحققت من الإتاحة المجانية ومشروعية الرابط.","I confirm I checked free access and lawful linking.")}</label><label>${say("ملاحظة المراجع","Reviewer note")}<textarea data-review-note maxlength="1000" rows="2"></textarea></label><label>${say("سبب الرفض (إلزامي عند الرفض)","Rejection reason (required when rejecting)")}<textarea data-rejection-reason maxlength="1000" rows="2"></textarea></label><div class="review-actions"><button class="button primary" type="button" data-resource-decision="approved">${say("اعتماد المصدر المجاني","Approve free resource")}</button><button class="button outline" type="button" data-resource-decision="rejected">${say("رفض","Reject")}</button></div></article>`;
  }

  async function loadResourceQueue() {
    try {
      const data = await api("/admin/resource-submissions", { headers: { Authorization: `Bearer ${moderatorToken}` } });
      byId("source-review-queue").innerHTML = data.submissions.map(resourceReviewCard).join("") || `<p>${say("لا توجد مصادر تنتظر المراجعة.","No source proposals are waiting for review.")}</p>`;
      status("source-review-status", say(`${data.submissions.length} مصادر بانتظار المراجعة البشرية.`,`${data.submissions.length} resource proposals awaiting human review.`));
    } catch (error) {
      status("source-review-status", error.message, true);
    }
  }

  async function loadAudit() {
    try {
      const data = await api("/admin/review-audit", { headers: { Authorization: `Bearer ${moderatorToken}` } });
      const audit = byId("review-audit");
      audit.innerHTML = data.audit.length
        ? data.audit.map(item => `<article class="review-card"><small>${esc(item.submission_type)} · ${esc(new Date(item.reviewed_at).toLocaleString())}</small><p><b>${esc(item.reviewer_name)}</b> — ${item.decision === "approved" ? say("اعتماد","Approved") : say("رفض","Rejected")}${item.free_access_confirmed ? ` · ${say("الإتاحة المجانية مؤكدة","Free access confirmed")}` : ""}</p>${item.reviewer_note ? `<p>${esc(item.reviewer_note)}</p>` : ""}<small>${esc(item.submission_id)}</small></article>`).join("")
        : `<p>${say("لا توجد قرارات مراجعة مسجلة بعد.","No review decisions have been recorded yet.")}</p>`;
    } catch (error) {
      status("review-audit-status", error.message, true);
    }
  }

  async function trackSubmission(formId, statusId, path) {
    const form = byId(formId);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const id = new FormData(event.currentTarget).get("id").trim();
      try {
        const result = await api(`${path}/${encodeURIComponent(id)}/status`);
        const statusText = result.status === "pending"
          ? say("بانتظار المراجعة البشرية.","Pending human review.")
          : result.status === "approved"
            ? say("اعتمدت المراجعة البشرية ونُشِر السجل.","Approved by human review and published.")
            : say(`رُفض: ${result.rejection_reason || "لم يذكر سبب مفصل."}`,`Rejected: ${result.rejection_reason || "No detailed reason was provided."}`);
        status(statusId, statusText, result.status === "rejected");
      } catch (error) {
        status(statusId, error.message, true);
      }
    });
  }
  trackSubmission("track-resource-form", "resource-tracking-status", "/resource-submissions");
  trackSubmission("track-research-form", "research-tracking-status", "/submissions");

  byId("review-auth-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    moderatorToken = form.get("token").trim();
    moderatorName = form.get("reviewer_name").trim();
    if (!moderatorName) {
      status("review-status", say("أدخل اسم المراجع قبل تحميل أدوات التحرير.","Enter the reviewer name before loading editor tools."), true);
      return;
    }
    await Promise.all([loadQueue(), loadResourceQueue(), loadAudit()]);
  });

  byId("room-create-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (!moderatorToken) {
      status("room-create-status", say("افتح أدوات التحرير باستخدام رمز المشرف أولًا.","Load editor tools with the moderator token first."), true);
      return;
    }
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      await api("/admin/rooms", {
        method: "POST",
        headers: { Authorization: `Bearer ${moderatorToken}` },
        body: JSON.stringify(form)
      });
      event.currentTarget.reset();
      status("room-create-status", say("أُنشئت غرفة النقاش.","Discussion room created."));
      await loadRooms();
    } catch (error) {
      status("room-create-status", error.message, true);
    }
  });

  messages.addEventListener("click", async event => {
    const button = event.target.closest("[data-delete-message]");
    const card = button?.closest("[data-message-id]");
    if (!button || !card || !activeRoom) return;
    button.disabled = true;
    try {
      await api(`/admin/rooms/${encodeURIComponent(activeRoom.id)}/messages/${encodeURIComponent(card.dataset.messageId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${moderatorToken}` }
      });
      card.remove();
      seenMessages.delete(Number(card.dataset.messageId));
    } catch (error) {
      status("message-status", error.message, true);
      button.disabled = false;
    }
  });

  byId("review-queue").addEventListener("click", async event => {
    const button = event.target.closest("[data-decision]");
    const card = button?.closest("[data-submission-id]");
    if (!button || !card) return;
    const freeAccessConfirmed = card.querySelector("[data-free-access-confirmation]")?.checked === true;
    const note = card.querySelector("[data-review-note]")?.value.trim() || "";
    const rejectionReason = card.querySelector("[data-rejection-reason]")?.value.trim() || "";
    if (button.dataset.decision === "approved" && !freeAccessConfirmed) {
      status("review-status", say("تحقق من الإتاحة المجانية ومشروعية الرابط وأكد ذلك قبل الاعتماد.","Verify and confirm free access and lawful linking before approval."), true);
      return;
    }
    if (button.dataset.decision === "rejected" && rejectionReason.length < 3) {
      status("review-status", say("أدخل سبب الرفض قبل إتمام القرار.","Enter a rejection reason before completing the decision."), true);
      return;
    }
    if (!moderatorName) {
      status("review-status", say("أعد تحميل أدوات التحرير وأدخل اسم المراجع.","Reload editor tools and enter the reviewer name."), true);
      return;
    }
    button.disabled = true;
    try {
      await api(`/admin/submissions/${encodeURIComponent(card.dataset.submissionId)}/review`, {
        method: "POST",
        headers: { Authorization: `Bearer ${moderatorToken}` },
        body: JSON.stringify({ decision: button.dataset.decision, free_access_confirmed: freeAccessConfirmed, reviewer_name: moderatorName, note, rejection_reason: rejectionReason })
      });
      status("review-status", say("حُفظ قرار المراجعة في سجل التدقيق.","The review decision was saved to the audit log."));
      await loadQueue();
    } catch (error) {
      status("review-status", error.message, true);
      button.disabled = false;
    }
  });

  byId("source-review-queue").addEventListener("click", async event => {
    const button = event.target.closest("[data-resource-decision]");
    const card = button?.closest("[data-resource-submission-id]");
    if (!button || !card) return;
    const freeAccessConfirmed = card.querySelector("[data-free-access-confirmation]")?.checked === true;
    const note = card.querySelector("[data-review-note]")?.value.trim() || "";
    const rejectionReason = card.querySelector("[data-rejection-reason]")?.value.trim() || "";
    if (button.dataset.resourceDecision === "approved" && !freeAccessConfirmed) {
      status("source-review-status", say("تحقق من الإتاحة المجانية ومشروعية الرابط وأكد ذلك قبل الاعتماد.","Verify and confirm free access and lawful linking before approval."), true);
      return;
    }
    if (button.dataset.resourceDecision === "rejected" && rejectionReason.length < 3) {
      status("source-review-status", say("أدخل سبب الرفض قبل إتمام القرار.","Enter a rejection reason before completing the decision."), true);
      return;
    }
    if (!moderatorName) {
      status("source-review-status", say("أعد تحميل أدوات التحرير وأدخل اسم المراجع.","Reload editor tools and enter the reviewer name."), true);
      return;
    }
    button.disabled = true;
    try {
      await api(`/admin/resource-submissions/${encodeURIComponent(card.dataset.resourceSubmissionId)}/review`, {
        method: "POST",
        headers: { Authorization: `Bearer ${moderatorToken}` },
        body: JSON.stringify({ decision: button.dataset.resourceDecision, free_access_confirmed: freeAccessConfirmed, reviewer_name: moderatorName, note, rejection_reason: rejectionReason })
      });
      status("source-review-status", say("حُفظ قرار المراجعة في سجل التدقيق.","The review decision was saved to the audit log."));
      await loadResourceQueue();
    } catch (error) {
      status("source-review-status", error.message, true);
      button.disabled = false;
    }
  });

  loadRooms();
  window.setInterval(loadMessages, 8000);
})();
