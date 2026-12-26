const DASHBOARD_HTML = `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Miyako Telegram Bot — Message Archive</title>
<style>
	:root {
		color-scheme: dark;
		--bg: #0f172a;
		--panel: #1e293b;
		--panel-alt: #162032;
		--border: #334155;
		--text: #f1f5f9;
		--muted: #94a3b8;
		--accent: #38bdf8;
		--accent-hover: #0ea5e9;
		--badge-bg: #0c4a6e;
		--badge-text: #bae6fd;
		--fixup-bg: #312e81;
		--fixup-text: #c7d2fe;
		--error-bg: #450a0a;
		--error-border: #991b1b;
		--error-text: #fecaca;
	}
	* { box-sizing: border-box; }
	body {
		margin: 0;
		font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
		background: var(--bg);
		color: var(--text);
		line-height: 1.5;
	}
	.container {
		max-width: 1280px;
		margin: 0 auto;
		padding: 20px 16px 40px;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 20px;
	}
	h1 {
		margin: 0;
		font-size: 1.35rem;
		font-weight: 700;
		letter-spacing: -0.01em;
	}
	.header-actions {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}
	.user-badge {
		font-size: 0.8rem;
		color: var(--badge-text);
		background: var(--badge-bg);
		border: 1px solid #0369a1;
		border-radius: 999px;
		padding: 4px 12px;
	}
	.stats {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 12px;
		margin-bottom: 16px;
	}
	.stat-card {
		background: var(--panel);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 14px 16px;
	}
	.stat-label {
		font-size: 0.82rem;
		color: var(--muted);
		margin-bottom: 4px;
	}
	.stat-value {
		font-size: 1.6rem;
		font-weight: 700;
		color: var(--text);
	}
	.filters {
		background: var(--panel);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 14px;
		margin-bottom: 16px;
		display: grid;
		grid-template-columns: repeat(12, minmax(0, 1fr));
		gap: 10px;
		align-items: end;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.field label {
		font-size: 0.78rem;
		color: var(--muted);
	}
	.col-q { grid-column: span 4; }
	.col-sender { grid-column: span 3; }
	.col-date { grid-column: span 2; }
	.col-check {
		grid-column: span 12;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding-top: 4px;
	}
	.checkbox-label {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 0.88rem;
		cursor: pointer;
	}
	input[type="text"],
	input[type="date"] {
		width: 100%;
		padding: 8px 10px;
		border-radius: 7px;
		border: 1px solid var(--border);
		background: var(--bg);
		color: var(--text);
		font-size: 0.88rem;
	}
	input:focus {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}
	button {
		cursor: pointer;
		border: 1px solid var(--border);
		border-radius: 7px;
		background: var(--panel-alt);
		color: var(--text);
		padding: 7px 14px;
		font-size: 0.85rem;
		font-weight: 500;
	}
	button:hover:not(:disabled) {
		border-color: var(--accent);
	}
	button:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}
	.btn-primary {
		background: var(--accent);
		border-color: var(--accent);
		color: #082f49;
		font-weight: 600;
	}
	.btn-primary:hover:not(:disabled) {
		background: var(--accent-hover);
		border-color: var(--accent-hover);
	}
	.btn-row {
		display: flex;
		gap: 8px;
		align-items: center;
	}
	.btn-mini {
		padding: 2px 8px;
		font-size: 0.72rem;
		border-radius: 5px;
		margin-top: 4px;
	}
	.banner {
		border-radius: 9px;
		padding: 12px 16px;
		margin-bottom: 14px;
		font-size: 0.9rem;
		background: var(--error-bg);
		border: 1px solid var(--error-border);
		color: var(--error-text);
		display: none;
	}
	.table-wrap {
		background: var(--panel);
		border: 1px solid var(--border);
		border-radius: 10px;
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		min-width: 780px;
	}
	th, td {
		padding: 12px 14px;
		text-align: left;
		vertical-align: top;
		border-bottom: 1px solid var(--border);
		font-size: 0.86rem;
	}
	th {
		background: var(--panel-alt);
		color: var(--muted);
		font-weight: 600;
		font-size: 0.8rem;
		white-space: nowrap;
	}
	tr:last-child td {
		border-bottom: none;
	}
	.col-time { width: 170px; white-space: nowrap; color: #cbd5e1; }
	.col-sender-cell { width: 220px; }
	.col-text-cell { min-width: 280px; max-width: 460px; }
	.col-links-cell { min-width: 240px; }
	.sender-name { font-weight: 600; color: var(--text); }
	.sender-meta { font-size: 0.78rem; color: var(--muted); margin-top: 2px; }
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin-top: 4px;
		margin-right: 4px;
		padding: 2px 8px;
		border-radius: 999px;
		font-size: 0.74rem;
		background: var(--bg);
		border: 1px solid var(--border);
		color: #cbd5e1;
	}
	.chip-btn {
		cursor: pointer;
	}
	.chip-btn:hover {
		border-color: var(--accent);
		color: var(--accent);
	}
	.raw-text {
		white-space: pre-wrap;
		word-break: break-word;
		color: var(--text);
	}
	.link-item {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		margin-bottom: 6px;
	}
	.link-item:last-child { margin-bottom: 0; }
	.link-pill {
		display: inline-block;
		padding: 2px 8px;
		border-radius: 6px;
		font-size: 0.76rem;
		word-break: break-all;
		text-decoration: none;
		background: var(--badge-bg);
		color: var(--badge-text);
		border: 1px solid #0369a1;
	}
	.link-pill:hover { text-decoration: underline; }
	.link-pill.fixup {
		background: var(--fixup-bg);
		color: var(--fixup-text);
		border-color: #4338ca;
	}
	.muted { color: var(--muted); }
	.status-row {
		padding: 32px 16px;
		text-align: center;
		color: var(--muted);
	}
	.pagination {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
		margin-top: 14px;
		font-size: 0.85rem;
		color: var(--muted);
	}
	@media (max-width: 900px) {
		.stats { grid-template-columns: 1fr; }
		.col-q, .col-sender, .col-date { grid-column: span 12; }
	}
</style>
</head>
<body>
<div class="container">
	<header>
		<h1>Miyako Telegram Bot — Message Archive</h1>
		<div class="header-actions">
			<span id="userBadge" class="user-badge">Zero Trust</span>
			<button id="refreshBtn" type="button">รีเฟรช</button>
		</div>
	</header>

	<section class="stats" aria-label="สรุปข้อมูล">
		<div class="stat-card">
			<div class="stat-label">ข้อความทั้งหมด</div>
			<div id="statTotal" class="stat-value">-</div>
		</div>
		<div class="stat-card">
			<div class="stat-label">ข้อความที่มีลิงก์</div>
			<div id="statLinks" class="stat-value">-</div>
		</div>
		<div class="stat-card">
			<div class="stat-label">ผู้ส่งไม่ซ้ำ</div>
			<div id="statSenders" class="stat-value">-</div>
		</div>
	</section>

	<form id="filterForm" class="filters">
		<div class="field col-q">
			<label for="qInput">ค้นหา (ข้อความ / ลิงก์ / ผู้ส่ง)</label>
			<input id="qInput" type="text" placeholder="เช่น x.com, @username, คำค้น...">
		</div>
		<div class="field col-sender">
			<label for="senderInput">ผู้ส่ง (ID / username / ชื่อ)</label>
			<input id="senderInput" type="text" placeholder="เช่น 123456789 หรือ alice">
		</div>
		<div class="field col-date">
			<label for="fromInput">ตั้งแต่วันที่</label>
			<input id="fromInput" type="date">
		</div>
		<div class="field col-date">
			<label for="toInput">ถึงวันที่</label>
			<input id="toInput" type="date">
		</div>
		<div class="col-check">
			<label class="checkbox-label">
				<input id="onlyLinksInput" type="checkbox">
				เฉพาะข้อความที่มีลิงก์
			</label>
			<div class="btn-row">
				<button id="resetBtn" type="button">ล้างตัวกรอง</button>
				<button type="submit" class="btn-primary">ค้นหา</button>
			</div>
		</div>
	</form>

	<div id="errorBanner" class="banner" role="alert"></div>

	<div class="table-wrap">
		<table>
			<thead>
				<tr>
					<th>วันเวลาส่ง</th>
					<th>ผู้ส่ง</th>
					<th>ข้อความต้นฉบับ</th>
					<th>ลิงก์ที่ตรวจพบ</th>
				</tr>
			</thead>
			<tbody id="tableBody">
				<tr><td colspan="4" class="status-row">กำลังโหลดข้อมูล...</td></tr>
			</tbody>
		</table>
	</div>

	<div class="pagination">
		<span id="pageInfo">-</span>
		<div class="btn-row">
			<button id="prevBtn" type="button" disabled>ก่อนหน้า</button>
			<button id="nextBtn" type="button" disabled>ถัดไป</button>
		</div>
	</div>
</div>

<script>
(() => {
	const PAGE_LIMIT = 50;
	let currentPage = 1;
	let totalPages = 1;

	const userBadge = document.getElementById('userBadge');
	const statTotal = document.getElementById('statTotal');
	const statLinks = document.getElementById('statLinks');
	const statSenders = document.getElementById('statSenders');
	const filterForm = document.getElementById('filterForm');
	const qInput = document.getElementById('qInput');
	const senderInput = document.getElementById('senderInput');
	const fromInput = document.getElementById('fromInput');
	const toInput = document.getElementById('toInput');
	const onlyLinksInput = document.getElementById('onlyLinksInput');
	const resetBtn = document.getElementById('resetBtn');
	const refreshBtn = document.getElementById('refreshBtn');
	const errorBanner = document.getElementById('errorBanner');
	const tableBody = document.getElementById('tableBody');
	const pageInfo = document.getElementById('pageInfo');
	const prevBtn = document.getElementById('prevBtn');
	const nextBtn = document.getElementById('nextBtn');

	const dateFmt = new Intl.DateTimeFormat('th-TH', {
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hour12: false,
	});

	function showError(msg) {
		errorBanner.textContent = msg;
		errorBanner.style.display = 'block';
	}

	function clearError() {
		errorBanner.textContent = '';
		errorBanner.style.display = 'none';
	}

	function localDateToMs(dateStr, endOfDay) {
		if (!dateStr) return null;
		const parts = dateStr.split('-').map(Number);
		if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
		const dt = endOfDay
			? new Date(parts[0], parts[1] - 1, parts[2], 23, 59, 59, 999)
			: new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
		return Number.isFinite(dt.getTime()) ? dt.getTime() : null;
	}

	function makeCopyButton(text, label) {
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.className = 'btn-mini';
		btn.textContent = label;
		btn.addEventListener('click', async () => {
			try {
				await navigator.clipboard.writeText(text);
				btn.textContent = 'คัดลอกแล้ว';
				setTimeout(() => { btn.textContent = label; }, 1200);
			} catch {
				btn.textContent = 'คัดลอกไม่สำเร็จ';
				setTimeout(() => { btn.textContent = label; }, 1500);
			}
		});
		return btn;
	}

	function isSafeHttpUrl(url) {
		return typeof url === 'string' && /^https?:\\/\\//i.test(url);
	}

	function renderLinkList(container, urls, isFixup) {
		for (const url of urls) {
			const row = document.createElement('div');
			row.className = 'link-item';
			if (isSafeHttpUrl(url)) {
				const a = document.createElement('a');
				a.href = url;
				a.target = '_blank';
				a.rel = 'noopener noreferrer';
				a.className = isFixup ? 'link-pill fixup' : 'link-pill';
				a.textContent = url;
				row.appendChild(a);
			} else {
				const span = document.createElement('span');
				span.className = isFixup ? 'link-pill fixup' : 'link-pill';
				span.textContent = url;
				row.appendChild(span);
			}
			row.appendChild(makeCopyButton(url, 'คัดลอก'));
			container.appendChild(row);
		}
	}

	function renderMessageRow(item) {
		const tr = document.createElement('tr');

		// 1. Sent timestamp
		const tdTime = document.createElement('td');
		tdTime.className = 'col-time';
		const dt = new Date(item.sent_at);
		if (Number.isFinite(dt.getTime())) {
			tdTime.textContent = dateFmt.format(dt);
			tdTime.title = dt.toISOString();
		} else {
			tdTime.textContent = '-';
		}
		tr.appendChild(tdTime);

		// 2. Sender & chat metadata
		const tdSender = document.createElement('td');
		tdSender.className = 'col-sender-cell';
		const nameEl = document.createElement('div');
		nameEl.className = 'sender-name';
		nameEl.textContent = item.sender_name || (item.sender_username ? '@' + item.sender_username : 'ไม่ระบุชื่อ');
		tdSender.appendChild(nameEl);

		if (item.sender_username) {
			const userEl = document.createElement('div');
			userEl.className = 'sender-meta';
			userEl.textContent = '@' + item.sender_username;
			tdSender.appendChild(userEl);
		}

		if (item.sender_id) {
			const idBtn = document.createElement('button');
			idBtn.type = 'button';
			idBtn.className = 'chip chip-btn';
			idBtn.textContent = 'ID: ' + item.sender_id;
			idBtn.title = 'กรองเฉพาะผู้ส่งนี้';
			idBtn.addEventListener('click', () => {
				senderInput.value = item.sender_id;
				currentPage = 1;
				loadMessages();
			});
			tdSender.appendChild(idBtn);
		}

		const chatChip = document.createElement('div');
		chatChip.className = 'chip';
		chatChip.textContent = item.chat_title ? 'แชท: ' + item.chat_title : 'Chat ID: ' + item.chat_id;
		tdSender.appendChild(chatChip);
		tr.appendChild(tdSender);

		// 3. Full raw message
		const tdText = document.createElement('td');
		tdText.className = 'col-text-cell';
		const textDiv = document.createElement('div');
		textDiv.className = 'raw-text';
		textDiv.textContent = item.raw_text;
		tdText.appendChild(textDiv);
		tdText.appendChild(makeCopyButton(item.raw_text, 'คัดลอกข้อความ'));
		tr.appendChild(tdText);

		// 4. Extracted links
		const tdLinks = document.createElement('td');
		tdLinks.className = 'col-links-cell';
		const hasPrimary = Array.isArray(item.links) && item.links.length > 0;
		const hasFixup = Array.isArray(item.fixup_links) && item.fixup_links.length > 0;
		if (!hasPrimary && !hasFixup) {
			const none = document.createElement('span');
			none.className = 'muted';
			none.textContent = 'ไม่มีลิงก์';
			tdLinks.appendChild(none);
		} else {
			if (hasPrimary) renderLinkList(tdLinks, item.links, false);
			if (hasFixup) renderLinkList(tdLinks, item.fixup_links, true);
		}
		tr.appendChild(tdLinks);

		return tr;
	}

	function setStatusMessage(msg) {
		tableBody.replaceChildren();
		const tr = document.createElement('tr');
		const td = document.createElement('td');
		td.colSpan = 4;
		td.className = 'status-row';
		td.textContent = msg;
		tr.appendChild(td);
		tableBody.appendChild(tr);
	}

	async function loadMessages() {
		clearError();
		setStatusMessage('กำลังโหลดข้อมูล...');
		prevBtn.disabled = true;
		nextBtn.disabled = true;

		const params = new URLSearchParams();
		params.set('page', String(currentPage));
		params.set('limit', String(PAGE_LIMIT));

		const q = qInput.value.trim();
		const sender = senderInput.value.trim();
		const fromMs = localDateToMs(fromInput.value, false);
		const toMs = localDateToMs(toInput.value, true);

		if (q) params.set('q', q);
		if (sender) params.set('sender', sender);
		if (fromMs !== null) params.set('from', String(fromMs));
		if (toMs !== null) params.set('to', String(toMs));
		if (onlyLinksInput.checked) params.set('only_links', '1');

		let res;
		try {
			res = await fetch('/admin/api/messages?' + params.toString(), {
				credentials: 'same-origin',
				headers: { Accept: 'application/json' },
			});
		} catch {
			showError('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
			setStatusMessage('โหลดข้อมูลไม่สำเร็จ');
			return;
		}

		let data = null;
		try {
			data = await res.json();
		} catch {
			data = null;
		}

		if (!res.ok) {
			const detail = data && typeof data.error === 'string' ? data.error : 'HTTP ' + res.status;
			showError('ไม่สามารถโหลดข้อมูลได้: ' + detail);
			setStatusMessage('เกิดข้อผิดพลาดในการโหลดข้อมูล');
			return;
		}

		if (data.viewer && data.viewer.email) {
			userBadge.textContent = data.viewer.email;
		} else if (data.viewer && data.viewer.commonName) {
			userBadge.textContent = data.viewer.commonName;
		}

		if (data.summary) {
			statTotal.textContent = String(data.summary.total_messages ?? 0);
			statLinks.textContent = String(data.summary.messages_with_links ?? 0);
			statSenders.textContent = String(data.summary.unique_senders ?? 0);
		}

		const items = Array.isArray(data.items) ? data.items : [];
		if (items.length === 0) {
			setStatusMessage('ไม่พบข้อความที่ตรงกับเงื่อนไข');
		} else {
			tableBody.replaceChildren();
			for (const item of items) {
				tableBody.appendChild(renderMessageRow(item));
			}
		}

		const pag = data.pagination || { page: 1, total: 0, total_pages: 1 };
		currentPage = pag.page;
		totalPages = pag.total_pages;
		pageInfo.textContent = 'หน้า ' + currentPage + ' / ' + totalPages + ' (ทั้งหมด ' + pag.total + ' รายการ)';
		prevBtn.disabled = currentPage <= 1;
		nextBtn.disabled = currentPage >= totalPages;
	}

	filterForm.addEventListener('submit', (e) => {
		e.preventDefault();
		currentPage = 1;
		loadMessages();
	});

	resetBtn.addEventListener('click', () => {
		qInput.value = '';
		senderInput.value = '';
		fromInput.value = '';
		toInput.value = '';
		onlyLinksInput.checked = false;
		currentPage = 1;
		loadMessages();
	});

	refreshBtn.addEventListener('click', () => {
		loadMessages();
	});

	prevBtn.addEventListener('click', () => {
		if (currentPage > 1) {
			currentPage--;
			loadMessages();
		}
	});

	nextBtn.addEventListener('click', () => {
		if (currentPage < totalPages) {
			currentPage++;
			loadMessages();
		}
	});

	loadMessages();
})();
</script>
</body>
</html>`;

export function renderDashboardHtml(): string {
	return DASHBOARD_HTML;
}
