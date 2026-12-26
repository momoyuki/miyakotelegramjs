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
		--pin-bg: #451a03;
		--pin-border: #d97706;
		--pin-text: #fde68a;
		--tag-bg: #064e3b;
		--tag-border: #059669;
		--tag-text: #a7f3d0;
		--danger-bg: #450a0a;
		--danger-border: #b91c1c;
		--danger-text: #fecaca;
		--error-bg: #450a0a;
		--error-border: #991b1b;
		--error-text: #fecaca;
		--notice-bg: #082f49;
		--notice-border: #0284c7;
		--notice-text: #bae6fd;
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
		max-width: 1360px;
		margin: 0 auto;
		padding: 20px 16px 48px;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 16px;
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
		gap: 8px;
		flex-wrap: wrap;
	}
	.user-badge {
		font-size: 0.78rem;
		color: var(--badge-text);
		background: var(--badge-bg);
		border: 1px solid #0369a1;
		border-radius: 999px;
		padding: 4px 12px;
	}
	.tabs {
		display: inline-flex;
		gap: 6px;
		padding: 4px;
		border-radius: 10px;
		background: var(--panel);
		border: 1px solid var(--border);
		margin-bottom: 16px;
	}
	.tab-btn {
		border: none;
		background: transparent;
		color: var(--muted);
		padding: 7px 14px;
		border-radius: 7px;
		font-size: 0.88rem;
		font-weight: 600;
		cursor: pointer;
	}
	.tab-btn:hover:not(.active) {
		color: var(--text);
		background: var(--panel-alt);
	}
	.tab-btn.active {
		background: var(--accent);
		color: #082f49;
	}
	.stats {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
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
		font-size: 0.8rem;
		color: var(--muted);
		margin-bottom: 4px;
	}
	.stat-value {
		font-size: 1.55rem;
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
		font-size: 0.77rem;
		color: var(--muted);
	}
	.col-q { grid-column: span 4; }
	.col-chat { grid-column: span 3; }
	.col-tag { grid-column: span 2; }
	.col-sender { grid-column: span 3; }
	.col-date { grid-column: span 3; }
	.col-presets {
		grid-column: span 6;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		padding-bottom: 2px;
	}
	.col-check {
		grid-column: span 12;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding-top: 4px;
		border-top: 1px solid var(--border);
	}
	.checks-group {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
		align-items: center;
	}
	.checkbox-label {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		font-size: 0.86rem;
		cursor: pointer;
	}
	input[type="text"],
	input[type="date"],
	select,
	textarea {
		width: 100%;
		padding: 8px 10px;
		border-radius: 7px;
		border: 1px solid var(--border);
		background: var(--bg);
		color: var(--text);
		font-size: 0.86rem;
		font-family: inherit;
	}
	textarea {
		resize: vertical;
		min-height: 88px;
	}
	input:focus, select:focus, textarea:focus {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}
	button {
		cursor: pointer;
		border: 1px solid var(--border);
		border-radius: 7px;
		background: var(--panel-alt);
		color: var(--text);
		padding: 7px 13px;
		font-size: 0.84rem;
		font-weight: 500;
		font-family: inherit;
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
	.btn-danger {
		background: var(--danger-bg);
		border-color: var(--danger-border);
		color: var(--danger-text);
	}
	.btn-danger:hover:not(:disabled) {
		border-color: #ef4444;
	}
	.btn-pin.active {
		background: var(--pin-bg);
		border-color: var(--pin-border);
		color: var(--pin-text);
	}
	.btn-row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
	}
	.btn-mini {
		padding: 3px 8px;
		font-size: 0.72rem;
		border-radius: 5px;
	}
	.banner {
		border-radius: 9px;
		padding: 11px 15px;
		margin-bottom: 14px;
		font-size: 0.88rem;
		display: none;
	}
	.banner.error {
		background: var(--error-bg);
		border: 1px solid var(--error-border);
		color: var(--error-text);
	}
	.banner.notice {
		background: var(--notice-bg);
		border: 1px solid var(--notice-border);
		color: var(--notice-text);
	}
	.hidden { display: none !important; }
	.table-wrap {
		background: var(--panel);
		border: 1px solid var(--border);
		border-radius: 10px;
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		min-width: 920px;
	}
	th, td {
		padding: 12px 13px;
		text-align: left;
		vertical-align: top;
		border-bottom: 1px solid var(--border);
		font-size: 0.85rem;
	}
	th {
		background: var(--panel-alt);
		color: var(--muted);
		font-weight: 600;
		font-size: 0.79rem;
		white-space: nowrap;
	}
	tr:last-child td { border-bottom: none; }
	tr.pinned {
		background: rgba(217, 119, 6, 0.09);
	}
	tr.pinned td:first-child {
		box-shadow: inset 3px 0 0 var(--pin-border);
	}
	.col-time { width: 160px; white-space: nowrap; color: #cbd5e1; }
	.col-sender-cell { width: 210px; }
	.col-text-cell { min-width: 260px; max-width: 440px; }
	.col-links-cell { min-width: 220px; }
	.col-actions-cell { width: 132px; }
	.sender-name { font-weight: 600; color: var(--text); }
	.sender-meta { font-size: 0.76rem; color: var(--muted); margin-top: 2px; }
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		margin-top: 4px;
		margin-right: 4px;
		padding: 2px 8px;
		border-radius: 999px;
		font-size: 0.73rem;
		background: var(--bg);
		border: 1px solid var(--border);
		color: #cbd5e1;
	}
	.chip-btn { cursor: pointer; }
	.chip-btn:hover {
		border-color: var(--accent);
		color: var(--accent);
	}
	.chip-pin {
		background: var(--pin-bg);
		border-color: var(--pin-border);
		color: var(--pin-text);
		font-weight: 600;
	}
	.chip-tag {
		background: var(--tag-bg);
		border-color: var(--tag-border);
		color: var(--tag-text);
	}
	.chip-tag:hover {
		border-color: #34d399;
		color: #ecfdf5;
	}
	.tags-row {
		display: flex;
		flex-wrap: wrap;
		gap: 2px;
		margin-top: 6px;
	}
	.note-box {
		margin-top: 7px;
		padding: 6px 9px;
		border-radius: 6px;
		border-left: 3px solid var(--accent);
		background: rgba(15, 23, 42, 0.7);
		color: #cbd5e1;
		font-size: 0.8rem;
		white-space: pre-wrap;
		word-break: break-word;
	}
	.raw-text {
		white-space: pre-wrap;
		word-break: break-word;
		color: var(--text);
	}
	.actions-stack {
		display: flex;
		flex-direction: column;
		gap: 6px;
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
		font-size: 0.75rem;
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

	/* Analytics view */
	.analytics-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		margin-bottom: 14px;
	}
	.range-chips {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.range-chip.active {
		background: var(--accent);
		border-color: var(--accent);
		color: #082f49;
		font-weight: 600;
	}
	.analytics-kpis {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 10px;
		margin-bottom: 16px;
	}
	.analytics-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 14px;
	}
	.panel {
		background: var(--panel);
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 16px;
	}
	.panel.full {
		grid-column: span 2;
	}
	.panel h2 {
		margin: 0 0 12px;
		font-size: 0.98rem;
		font-weight: 600;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	.legend {
		display: inline-flex;
		align-items: center;
		gap: 12px;
		font-size: 0.76rem;
		font-weight: 400;
		color: var(--muted);
	}
	.legend-dot {
		display: inline-block;
		width: 10px;
		height: 10px;
		border-radius: 2px;
		margin-right: 4px;
		vertical-align: middle;
	}
	.chart-wrap {
		width: 100%;
		overflow-x: auto;
	}
	.bar-list {
		display: flex;
		flex-direction: column;
		gap: 9px;
	}
	.bar-row {
		display: grid;
		grid-template-columns: minmax(110px, 160px) 1fr auto;
		align-items: center;
		gap: 10px;
		font-size: 0.82rem;
		cursor: pointer;
		padding: 4px 6px;
		border-radius: 6px;
		border: 1px solid transparent;
	}
	.bar-row:hover {
		background: var(--panel-alt);
		border-color: var(--border);
	}
	.bar-label {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--text);
		font-weight: 500;
	}
	.bar-track {
		height: 12px;
		background: var(--bg);
		border-radius: 999px;
		overflow: hidden;
		border: 1px solid #1e293b;
	}
	.bar-fill {
		height: 100%;
		border-radius: 999px;
	}
	.bar-value {
		white-space: nowrap;
		color: var(--muted);
		font-size: 0.78rem;
		min-width: 72px;
		text-align: right;
	}
	.empty-chart {
		padding: 28px 12px;
		text-align: center;
		color: var(--muted);
		font-size: 0.86rem;
	}

	/* Modal */
	.modal-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(2, 6, 23, 0.75);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 16px;
		z-index: 50;
	}
	.modal-card {
		width: 100%;
		max-width: 520px;
		background: var(--panel);
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 20px;
		box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
	}
	.modal-card h3 {
		margin: 0 0 12px;
		font-size: 1.05rem;
	}
	.modal-preview {
		font-size: 0.8rem;
		color: var(--muted);
		background: var(--bg);
		border: 1px solid var(--border);
		border-radius: 7px;
		padding: 8px 10px;
		max-height: 80px;
		overflow-y: auto;
		margin-bottom: 12px;
		white-space: pre-wrap;
		word-break: break-word;
	}
	.modal-field {
		margin-bottom: 12px;
	}
	.modal-field label {
		display: block;
		font-size: 0.8rem;
		color: var(--muted);
		margin-bottom: 5px;
	}
	.tag-suggestions {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
		margin-top: 6px;
	}
	.modal-footer {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
		margin-top: 14px;
	}
	.char-count {
		font-size: 0.74rem;
		color: var(--muted);
		text-align: right;
		margin-top: 3px;
	}

	@media (max-width: 1024px) {
		.stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
		.analytics-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
		.analytics-grid { grid-template-columns: 1fr; }
		.panel.full { grid-column: span 1; }
		.col-q, .col-chat, .col-tag, .col-sender, .col-date, .col-presets { grid-column: span 6; }
	}
	@media (max-width: 640px) {
		.stats, .analytics-kpis { grid-template-columns: 1fr; }
		.col-q, .col-chat, .col-tag, .col-sender, .col-date, .col-presets { grid-column: span 12; }
	}
</style>
</head>
<body>
<div class="container">
	<header>
		<h1>Miyako Telegram Bot — Message Archive</h1>
		<div class="header-actions">
			<span id="userBadge" class="user-badge">Zero Trust</span>
			<button id="exportCsvBtn" type="button">Export CSV</button>
			<button id="exportJsonBtn" type="button">Export JSON</button>
			<button id="refreshBtn" type="button">รีเฟรช</button>
		</div>
	</header>

	<div class="tabs" role="tablist" aria-label="มุมมอง Dashboard">
		<button id="tabMessages" type="button" class="tab-btn active" role="tab" aria-selected="true">รายการข้อความ</button>
		<button id="tabAnalytics" type="button" class="tab-btn" role="tab" aria-selected="false">สถิติ &amp; วิเคราะห์</button>
	</div>

	<section class="stats" aria-label="สรุปข้อมูลทั้งหมด">
		<div class="stat-card">
			<div class="stat-label">ข้อความทั้งหมด</div>
			<div id="statTotal" class="stat-value">-</div>
		</div>
		<div class="stat-card">
			<div class="stat-label">ข้อความที่มีลิงก์</div>
			<div id="statLinks" class="stat-value">-</div>
		</div>
		<div class="stat-card">
			<div class="stat-label">ปักหมุดแล้ว</div>
			<div id="statPinned" class="stat-value">-</div>
		</div>
		<div class="stat-card">
			<div class="stat-label">ผู้ส่งไม่ซ้ำ</div>
			<div id="statSenders" class="stat-value">-</div>
		</div>
	</section>

	<form id="filterForm" class="filters">
		<div class="field col-q">
			<label for="qInput">ค้นหา (ข้อความ / ลิงก์ / ผู้ส่ง / แท็ก / โน้ต)</label>
			<input id="qInput" type="text" placeholder="เช่น x.com, @username, #art, โน้ต...">
		</div>
		<div class="field col-chat">
			<label for="chatSelect">กลุ่มแชท / ช่อง</label>
			<select id="chatSelect">
				<option value="">ทุกแชท</option>
			</select>
		</div>
		<div class="field col-tag">
			<label for="tagSelect">แท็ก</label>
			<select id="tagSelect">
				<option value="">ทุกแท็ก</option>
			</select>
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
		<div class="col-presets">
			<span class="muted" style="font-size:0.78rem;">ช่วงเวลาด่วน:</span>
			<button type="button" class="btn-mini" data-preset="today">วันนี้</button>
			<button type="button" class="btn-mini" data-preset="7d">7 วัน</button>
			<button type="button" class="btn-mini" data-preset="month">เดือนนี้</button>
		</div>
		<div class="col-check">
			<div class="checks-group">
				<label class="checkbox-label">
					<input id="onlyLinksInput" type="checkbox">
					เฉพาะข้อความที่มีลิงก์
				</label>
				<label class="checkbox-label">
					<input id="onlyPinnedInput" type="checkbox">
					เฉพาะที่ปักหมุด
				</label>
			</div>
			<div class="btn-row">
				<button id="resetBtn" type="button">ล้างตัวกรอง</button>
				<button type="submit" class="btn-primary">ค้นหา</button>
			</div>
		</div>
	</form>

	<div id="errorBanner" class="banner error" role="alert"></div>
	<div id="noticeBanner" class="banner notice" role="status"></div>

	<section id="messagesView">
		<div class="table-wrap">
			<table>
				<thead>
					<tr>
						<th>วันเวลาส่ง</th>
						<th>ผู้ส่ง / แชท</th>
						<th>ข้อความต้นฉบับ / แท็ก / โน้ต</th>
						<th>ลิงก์ที่ตรวจพบ</th>
						<th>จัดการ</th>
					</tr>
				</thead>
				<tbody id="tableBody">
					<tr><td colspan="5" class="status-row">กำลังโหลดข้อมูล...</td></tr>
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
	</section>

	<section id="analyticsView" class="hidden" aria-label="สถิติและการวิเคราะห์">
		<div class="analytics-toolbar">
			<div class="range-chips" role="group" aria-label="ช่วงวันที่สำหรับกราฟ">
				<button type="button" class="range-chip" data-range="7">7 วัน</button>
				<button type="button" class="range-chip active" data-range="30">30 วัน</button>
				<button type="button" class="range-chip" data-range="90">90 วัน</button>
				<button type="button" class="range-chip" data-range="all">ทั้งหมด</button>
			</div>
			<span id="analyticsRangeNote" class="muted" style="font-size:0.8rem;">อ้างอิงตามตัวกรองปัจจุบัน</span>
		</div>

		<div class="analytics-kpis">
			<div class="stat-card">
				<div class="stat-label">ข้อความ (ตามตัวกรอง)</div>
				<div id="anTotal" class="stat-value">-</div>
			</div>
			<div class="stat-card">
				<div class="stat-label">ข้อความมีลิงก์</div>
				<div id="anWithLinks" class="stat-value">-</div>
			</div>
			<div class="stat-card">
				<div class="stat-label">จำนวนลิงก์รวม</div>
				<div id="anTotalLinks" class="stat-value">-</div>
			</div>
			<div class="stat-card">
				<div class="stat-label">ผู้ส่งไม่ซ้ำ</div>
				<div id="anSenders" class="stat-value">-</div>
			</div>
			<div class="stat-card">
				<div class="stat-label">ปักหมุด</div>
				<div id="anPinned" class="stat-value">-</div>
			</div>
		</div>

		<div class="analytics-grid">
			<div class="panel full">
				<h2>
					<span>จำนวนข้อความรายวัน</span>
					<span class="legend">
						<span><span class="legend-dot" style="background:#38bdf8;"></span>ทั้งหมด</span>
						<span><span class="legend-dot" style="background:#818cf8;"></span>มีลิงก์</span>
					</span>
				</h2>
				<div id="dailyChart" class="chart-wrap"></div>
			</div>

			<div class="panel">
				<h2>
					<span>สัดส่วนโดเมนลิงก์</span>
					<span id="domainSampleNote" class="muted" style="font-size:0.74rem;font-weight:400;"></span>
				</h2>
				<div id="domainChart" class="bar-list"></div>
			</div>

			<div class="panel">
				<h2>Top ผู้ส่ง</h2>
				<div id="topSendersChart" class="bar-list"></div>
			</div>

			<div class="panel full">
				<h2>Top แชท / กลุ่ม</h2>
				<div id="topChatsChart" class="bar-list"></div>
			</div>
		</div>
	</section>
</div>

<div id="editModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="editModalTitle">
	<div class="modal-card">
		<h3 id="editModalTitle">แก้ไขแท็ก / โน้ต / ปักหมุด</h3>
		<div id="editModalPreview" class="modal-preview"></div>
		<div id="editModalError" class="banner error" role="alert"></div>
		<form id="editForm">
			<div class="modal-field">
				<label for="editTagsInput">แท็ก (คั่นด้วยเครื่องหมายจุลภาค , สูงสุด 20 แท็ก)</label>
				<input id="editTagsInput" type="text" placeholder="เช่น art, reference, important">
				<div id="editTagSuggestions" class="tag-suggestions"></div>
			</div>
			<div class="modal-field">
				<label for="editNoteInput">โน้ต (สูงสุด 1,000 ตัวอักษร)</label>
				<textarea id="editNoteInput" maxlength="1000" placeholder="บันทึกเพิ่มเติมเกี่ยวกับข้อความนี้..."></textarea>
				<div id="editNoteCount" class="char-count">0 / 1000</div>
			</div>
			<div class="modal-field">
				<label class="checkbox-label">
					<input id="editPinnedInput" type="checkbox">
					ปักหมุดข้อความนี้ไว้ด้านบนสุด
				</label>
			</div>
			<div class="modal-footer">
				<button id="editCancelBtn" type="button">ยกเลิก</button>
				<button id="editSaveBtn" type="submit" class="btn-primary">บันทึก</button>
			</div>
		</form>
	</div>
</div>

<script>
(() => {
	const PAGE_LIMIT = 50;
	const SVG_NS = 'http://www.w3.org/2000/svg';
	const DOMAIN_COLORS = ['#38bdf8', '#818cf8', '#34d399', '#fbbf24', '#f472b6', '#fb923c', '#22d3ee', '#a78bfa', '#4ade80', '#94a3b8', '#64748b'];

	let currentPage = 1;
	let totalPages = 1;
	let activeTab = 'messages';
	let analyticsRange = '30';
	let editingItem = null;
	let cachedTags = [];

	const userBadge = document.getElementById('userBadge');
	const tabMessages = document.getElementById('tabMessages');
	const tabAnalytics = document.getElementById('tabAnalytics');
	const messagesView = document.getElementById('messagesView');
	const analyticsView = document.getElementById('analyticsView');
	const exportCsvBtn = document.getElementById('exportCsvBtn');
	const exportJsonBtn = document.getElementById('exportJsonBtn');
	const refreshBtn = document.getElementById('refreshBtn');

	const statTotal = document.getElementById('statTotal');
	const statLinks = document.getElementById('statLinks');
	const statPinned = document.getElementById('statPinned');
	const statSenders = document.getElementById('statSenders');

	const filterForm = document.getElementById('filterForm');
	const qInput = document.getElementById('qInput');
	const chatSelect = document.getElementById('chatSelect');
	const tagSelect = document.getElementById('tagSelect');
	const senderInput = document.getElementById('senderInput');
	const fromInput = document.getElementById('fromInput');
	const toInput = document.getElementById('toInput');
	const onlyLinksInput = document.getElementById('onlyLinksInput');
	const onlyPinnedInput = document.getElementById('onlyPinnedInput');
	const resetBtn = document.getElementById('resetBtn');

	const errorBanner = document.getElementById('errorBanner');
	const noticeBanner = document.getElementById('noticeBanner');
	const tableBody = document.getElementById('tableBody');
	const pageInfo = document.getElementById('pageInfo');
	const prevBtn = document.getElementById('prevBtn');
	const nextBtn = document.getElementById('nextBtn');

	const anTotal = document.getElementById('anTotal');
	const anWithLinks = document.getElementById('anWithLinks');
	const anTotalLinks = document.getElementById('anTotalLinks');
	const anSenders = document.getElementById('anSenders');
	const anPinned = document.getElementById('anPinned');
	const analyticsRangeNote = document.getElementById('analyticsRangeNote');
	const dailyChart = document.getElementById('dailyChart');
	const domainChart = document.getElementById('domainChart');
	const domainSampleNote = document.getElementById('domainSampleNote');
	const topSendersChart = document.getElementById('topSendersChart');
	const topChatsChart = document.getElementById('topChatsChart');

	const editModal = document.getElementById('editModal');
	const editModalPreview = document.getElementById('editModalPreview');
	const editModalError = document.getElementById('editModalError');
	const editForm = document.getElementById('editForm');
	const editTagsInput = document.getElementById('editTagsInput');
	const editTagSuggestions = document.getElementById('editTagSuggestions');
	const editNoteInput = document.getElementById('editNoteInput');
	const editNoteCount = document.getElementById('editNoteCount');
	const editPinnedInput = document.getElementById('editPinnedInput');
	const editCancelBtn = document.getElementById('editCancelBtn');
	const editSaveBtn = document.getElementById('editSaveBtn');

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

	function showNotice(msg) {
		noticeBanner.textContent = msg;
		noticeBanner.style.display = 'block';
	}

	function clearNotice() {
		noticeBanner.textContent = '';
		noticeBanner.style.display = 'none';
	}

	function pad2(n) {
		return n < 10 ? '0' + n : String(n);
	}

	function formatLocalDateInput(dt) {
		return dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate());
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

	function buildFilterQueryParams() {
		const params = new URLSearchParams();
		const q = qInput.value.trim();
		const chatId = chatSelect.value.trim();
		const tag = tagSelect.value.trim();
		const sender = senderInput.value.trim();
		const fromMs = localDateToMs(fromInput.value, false);
		const toMs = localDateToMs(toInput.value, true);

		if (q) params.set('q', q);
		if (chatId) params.set('chat_id', chatId);
		if (tag) params.set('tag', tag);
		if (sender) params.set('sender', sender);
		if (fromMs !== null) params.set('from', String(fromMs));
		if (toMs !== null) params.set('to', String(toMs));
		if (onlyLinksInput.checked) params.set('only_links', '1');
		if (onlyPinnedInput.checked) params.set('pinned', '1');
		return params;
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

	function setActiveTab(tab) {
		activeTab = tab;
		const isMessages = tab === 'messages';
		tabMessages.classList.toggle('active', isMessages);
		tabMessages.setAttribute('aria-selected', String(isMessages));
		tabAnalytics.classList.toggle('active', !isMessages);
		tabAnalytics.setAttribute('aria-selected', String(!isMessages));
		messagesView.classList.toggle('hidden', !isMessages);
		analyticsView.classList.toggle('hidden', isMessages);

		if (isMessages) {
			loadMessages();
		} else {
			loadAnalytics();
		}
	}

	function ensureSelectOption(selectEl, value, label) {
		if (!value) return;
		for (let i = 0; i < selectEl.options.length; i++) {
			if (selectEl.options[i].value === value) return;
		}
		const opt = document.createElement('option');
		opt.value = value;
		opt.textContent = label;
		selectEl.appendChild(opt);
	}

	async function loadFilterOptions() {
		try {
			const res = await fetch('/admin/api/filters', {
				credentials: 'same-origin',
				headers: { Accept: 'application/json' },
			});
			if (!res.ok) return;
			const data = await res.json();

			const prevChat = chatSelect.value;
			chatSelect.replaceChildren();
			const allChatOpt = document.createElement('option');
			allChatOpt.value = '';
			allChatOpt.textContent = 'ทุกแชท';
			chatSelect.appendChild(allChatOpt);

			const chats = Array.isArray(data.chats) ? data.chats : [];
			for (const c of chats) {
				const opt = document.createElement('option');
				opt.value = c.chat_id;
				opt.textContent = (c.chat_title ? c.chat_title : 'Chat ' + c.chat_id) + ' (' + c.message_count + ')';
				chatSelect.appendChild(opt);
			}
			if (prevChat) {
				ensureSelectOption(chatSelect, prevChat, 'Chat ' + prevChat);
				chatSelect.value = prevChat;
			}

			const prevTag = tagSelect.value;
			tagSelect.replaceChildren();
			const allTagOpt = document.createElement('option');
			allTagOpt.value = '';
			allTagOpt.textContent = 'ทุกแท็ก';
			tagSelect.appendChild(allTagOpt);

			cachedTags = Array.isArray(data.tags) ? data.tags : [];
			for (const t of cachedTags) {
				const opt = document.createElement('option');
				opt.value = t.tag;
				opt.textContent = '#' + t.tag + ' (' + t.count + ')';
				tagSelect.appendChild(opt);
			}
			if (prevTag) {
				ensureSelectOption(tagSelect, prevTag, '#' + prevTag);
				tagSelect.value = prevTag;
			}
		} catch {
			// Keep existing options if filter fetch fails transiently.
		}
	}

	function parseTagsInput(raw) {
		return raw
			.split(',')
			.map((t) => t.trim().replace(/^#+/, '').trim())
			.filter((t) => t.length > 0);
	}

	function updateNoteCounter() {
		editNoteCount.textContent = editNoteInput.value.length + ' / 1000';
	}

	function openEditModal(item) {
		editingItem = item;
		editModalError.textContent = '';
		editModalError.style.display = 'none';
		editModalPreview.textContent = item.raw_text || '';
		editTagsInput.value = Array.isArray(item.tags) ? item.tags.join(', ') : '';
		editNoteInput.value = item.note || '';
		editPinnedInput.checked = Boolean(item.is_pinned);
		updateNoteCounter();

		editTagSuggestions.replaceChildren();
		for (const t of cachedTags.slice(0, 12)) {
			const chip = document.createElement('button');
			chip.type = 'button';
			chip.className = 'btn-mini chip-tag';
			chip.textContent = '+ #' + t.tag;
			chip.addEventListener('click', () => {
				const current = parseTagsInput(editTagsInput.value);
				const exists = current.some((x) => x.toLowerCase() === t.tag.toLowerCase());
				if (!exists) {
					current.push(t.tag);
					editTagsInput.value = current.join(', ');
				}
			});
			editTagSuggestions.appendChild(chip);
		}

		editModal.classList.remove('hidden');
		editTagsInput.focus();
	}

	function closeEditModal() {
		editingItem = null;
		editModal.classList.add('hidden');
	}

	async function patchMessage(id, payload) {
		const res = await fetch('/admin/api/messages/' + encodeURIComponent(String(id)), {
			method: 'PATCH',
			credentials: 'same-origin',
			headers: {
				'content-type': 'application/json',
				Accept: 'application/json',
			},
			body: JSON.stringify(payload),
		});
		let data = null;
		try {
			data = await res.json();
		} catch {
			data = null;
		}
		if (!res.ok) {
			const msg = data && typeof data.error === 'string' ? data.error : 'HTTP ' + res.status;
			throw new Error(msg);
		}
		return data.item;
	}

	async function removeMessage(item) {
		const snippet = (item.raw_text || '').slice(0, 60);
		if (!window.confirm('ต้องการลบข้อความนี้ถาวรหรือไม่?\\n"' + snippet + (item.raw_text && item.raw_text.length > 60 ? '...' : '') + '"')) {
			return;
		}
		clearError();
		clearNotice();
		try {
			const res = await fetch('/admin/api/messages/' + encodeURIComponent(String(item.id)), {
				method: 'DELETE',
				credentials: 'same-origin',
				headers: { Accept: 'application/json' },
			});
			let data = null;
			try {
				data = await res.json();
			} catch {
				data = null;
			}
			if (!res.ok) {
				const msg = data && typeof data.error === 'string' ? data.error : 'HTTP ' + res.status;
				throw new Error(msg);
			}
			showNotice('ลบข้อความเรียบร้อยแล้ว');
			await Promise.all([loadMessages(), loadFilterOptions()]);
		} catch (err) {
			showError('ลบข้อความไม่สำเร็จ: ' + (err && err.message ? err.message : 'ไม่ทราบสาเหตุ'));
		}
	}

	function renderMessageRow(item) {
		const tr = document.createElement('tr');
		if (item.is_pinned) tr.className = 'pinned';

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
		if (item.is_pinned) {
			const pinDiv = document.createElement('div');
			const pinBadge = document.createElement('span');
			pinBadge.className = 'chip chip-pin';
			pinBadge.textContent = 'ปักหมุด';
			pinDiv.appendChild(pinBadge);
			tdTime.appendChild(pinDiv);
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

		const chatBtn = document.createElement('button');
		chatBtn.type = 'button';
		chatBtn.className = 'chip chip-btn';
		chatBtn.textContent = item.chat_title ? 'แชท: ' + item.chat_title : 'Chat ID: ' + item.chat_id;
		chatBtn.title = 'กรองเฉพาะแชทนี้';
		chatBtn.addEventListener('click', () => {
			ensureSelectOption(chatSelect, item.chat_id, item.chat_title || 'Chat ' + item.chat_id);
			chatSelect.value = item.chat_id;
			currentPage = 1;
			loadMessages();
		});
		tdSender.appendChild(chatBtn);
		tr.appendChild(tdSender);

		// 3. Full raw message, tags & note
		const tdText = document.createElement('td');
		tdText.className = 'col-text-cell';
		const textDiv = document.createElement('div');
		textDiv.className = 'raw-text';
		textDiv.textContent = item.raw_text;
		tdText.appendChild(textDiv);

		const copyRow = document.createElement('div');
		copyRow.style.marginTop = '4px';
		copyRow.appendChild(makeCopyButton(item.raw_text, 'คัดลอกข้อความ'));
		tdText.appendChild(copyRow);

		if (Array.isArray(item.tags) && item.tags.length > 0) {
			const tagsRow = document.createElement('div');
			tagsRow.className = 'tags-row';
			for (const tag of item.tags) {
				const tBtn = document.createElement('button');
				tBtn.type = 'button';
				tBtn.className = 'chip chip-btn chip-tag';
				tBtn.textContent = '#' + tag;
				tBtn.title = 'กรองตามแท็กนี้';
				tBtn.addEventListener('click', () => {
					ensureSelectOption(tagSelect, tag, '#' + tag);
					tagSelect.value = tag;
					currentPage = 1;
					loadMessages();
				});
				tagsRow.appendChild(tBtn);
			}
			tdText.appendChild(tagsRow);
		}

		if (item.note) {
			const noteDiv = document.createElement('div');
			noteDiv.className = 'note-box';
			noteDiv.textContent = 'โน้ต: ' + item.note;
			tdText.appendChild(noteDiv);
		}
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

		// 5. Actions
		const tdAct = document.createElement('td');
		tdAct.className = 'col-actions-cell';
		const stack = document.createElement('div');
		stack.className = 'actions-stack';

		const pinBtn = document.createElement('button');
		pinBtn.type = 'button';
		pinBtn.className = item.is_pinned ? 'btn-mini btn-pin active' : 'btn-mini btn-pin';
		pinBtn.textContent = item.is_pinned ? 'เลิกปักหมุด' : 'ปักหมุด';
		pinBtn.addEventListener('click', async () => {
			pinBtn.disabled = true;
			clearError();
			clearNotice();
			try {
				await patchMessage(item.id, { is_pinned: !item.is_pinned });
				await loadMessages();
			} catch (err) {
				showError('อัปเดตสถานะปักหมุดไม่สำเร็จ: ' + (err && err.message ? err.message : 'ไม่ทราบสาเหตุ'));
				pinBtn.disabled = false;
			}
		});
		stack.appendChild(pinBtn);

		const editBtn = document.createElement('button');
		editBtn.type = 'button';
		editBtn.className = 'btn-mini';
		editBtn.textContent = 'แท็ก / โน้ต';
		editBtn.addEventListener('click', () => openEditModal(item));
		stack.appendChild(editBtn);

		const delBtn = document.createElement('button');
		delBtn.type = 'button';
		delBtn.className = 'btn-mini btn-danger';
		delBtn.textContent = 'ลบ';
		delBtn.addEventListener('click', () => removeMessage(item));
		stack.appendChild(delBtn);

		tdAct.appendChild(stack);
		tr.appendChild(tdAct);

		return tr;
	}

	function setStatusMessage(msg) {
		tableBody.replaceChildren();
		const tr = document.createElement('tr');
		const td = document.createElement('td');
		td.colSpan = 5;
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

		const params = buildFilterQueryParams();
		params.set('page', String(currentPage));
		params.set('limit', String(PAGE_LIMIT));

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
		statPinned.textContent = String(data.pinned_total ?? 0);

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

	function fillDailySeries(dailyRows, rangeDays) {
		const map = new Map();
		for (const row of dailyRows) {
			map.set(row.date, row);
		}
		if (!rangeDays) return dailyRows;

		const series = [];
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		for (let i = rangeDays - 1; i >= 0; i--) {
			const d = new Date(today);
			d.setDate(today.getDate() - i);
			const key = formatLocalDateInput(d);
			const hit = map.get(key);
			series.push(hit ? hit : { date: key, total: 0, with_links: 0 });
		}
		return series;
	}

	function svgEl(tag, attrs) {
		const el = document.createElementNS(SVG_NS, tag);
		if (attrs) {
			for (const k of Object.keys(attrs)) {
				el.setAttribute(k, String(attrs[k]));
			}
		}
		return el;
	}

	function renderDailyChart(dailyRows, rangeDays) {
		dailyChart.replaceChildren();
		const series = fillDailySeries(dailyRows, rangeDays);
		if (series.length === 0) {
			const empty = document.createElement('div');
			empty.className = 'empty-chart';
			empty.textContent = 'ไม่มีข้อมูลในช่วงเวลานี้';
			dailyChart.appendChild(empty);
			return;
		}

		let maxVal = 1;
		for (const pt of series) {
			if (pt.total > maxVal) maxVal = pt.total;
		}

		const width = Math.max(640, series.length * (series.length > 45 ? 10 : 22));
		const height = 220;
		const padTop = 18;
		const padRight = 16;
		const padBottom = 34;
		const padLeft = 40;
		const plotW = width - padLeft - padRight;
		const plotH = height - padTop - padBottom;

		const svg = svgEl('svg', {
			viewBox: '0 0 ' + width + ' ' + height,
			width: '100%',
			height: height,
			role: 'img',
			'aria-label': 'กราฟจำนวนข้อความรายวัน',
			style: 'min-width:' + Math.min(width, 640) + 'px;display:block;',
		});

		const gridSteps = 4;
		for (let i = 0; i <= gridSteps; i++) {
			const val = Math.round((maxVal * i) / gridSteps);
			const y = padTop + plotH - (plotH * i) / gridSteps;
			svg.appendChild(svgEl('line', {
				x1: padLeft,
				x2: width - padRight,
				y1: y,
				y2: y,
				stroke: '#334155',
				'stroke-dasharray': i === 0 ? '' : '3,3',
				'stroke-width': 1,
			}));
			const lbl = svgEl('text', {
				x: padLeft - 8,
				y: y + 4,
				fill: '#94a3b8',
				'font-size': 11,
				'text-anchor': 'end',
			});
			lbl.textContent = String(val);
			svg.appendChild(lbl);
		}

		const stepW = plotW / series.length;
		const barW = Math.max(3, Math.min(20, stepW * 0.72));
		const labelEvery = Math.max(1, Math.ceil(series.length / 10));

		for (let i = 0; i < series.length; i++) {
			const pt = series[i];
			const x = padLeft + i * stepW + (stepW - barW) / 2;
			const totalH = (pt.total / maxVal) * plotH;
			const linkH = (pt.with_links / maxVal) * plotH;

			const g = svgEl('g');
			const tip = svgEl('title');
			tip.textContent = pt.date + ': ทั้งหมด ' + pt.total + ' ข้อความ, มีลิงก์ ' + pt.with_links + ' ข้อความ';
			g.appendChild(tip);

			if (pt.total > 0) {
				g.appendChild(svgEl('rect', {
					x: x,
					y: padTop + plotH - totalH,
					width: barW,
					height: Math.max(2, totalH),
					rx: 2,
					fill: '#38bdf8',
				}));
			}
			if (pt.with_links > 0) {
				g.appendChild(svgEl('rect', {
					x: x,
					y: padTop + plotH - linkH,
					width: barW,
					height: Math.max(2, linkH),
					rx: 2,
					fill: '#818cf8',
				}));
			}
			svg.appendChild(g);

			if (i % labelEvery === 0 || i === series.length - 1) {
				const xl = svgEl('text', {
					x: x + barW / 2,
					y: height - 10,
					fill: '#94a3b8',
					'font-size': 10,
					'text-anchor': 'middle',
				});
				xl.textContent = pt.date.slice(5);
				svg.appendChild(xl);
			}
		}

		dailyChart.appendChild(svg);
	}

	function renderBarList(container, rows, emptyText, colorFn, onClickRow) {
		container.replaceChildren();
		if (!rows || rows.length === 0) {
			const empty = document.createElement('div');
			empty.className = 'empty-chart';
			empty.textContent = emptyText;
			container.appendChild(empty);
			return;
		}
		let maxCount = 1;
		for (const r of rows) {
			if (r.count > maxCount) maxCount = r.count;
		}

		for (let i = 0; i < rows.length; i++) {
			const r = rows[i];
			const el = document.createElement('div');
			el.className = 'bar-row';
			el.title = r.title || r.label;
			if (onClickRow) {
				el.addEventListener('click', () => onClickRow(r));
			}

			const lbl = document.createElement('div');
			lbl.className = 'bar-label';
			lbl.textContent = r.label;

			const track = document.createElement('div');
			track.className = 'bar-track';
			const fill = document.createElement('div');
			fill.className = 'bar-fill';
			fill.style.width = Math.max(2, Math.round((r.count / maxCount) * 100)) + '%';
			fill.style.background = colorFn(i);
			track.appendChild(fill);

			const val = document.createElement('div');
			val.className = 'bar-value';
			val.textContent = r.valueText;

			el.appendChild(lbl);
			el.appendChild(track);
			el.appendChild(val);
			container.appendChild(el);
		}
	}

	async function loadAnalytics() {
		clearError();
		const params = buildFilterQueryParams();
		params.set('tz_offset', String(-new Date().getTimezoneOffset()));

		let rangeDays = null;
		if (!fromInput.value && !toInput.value && analyticsRange !== 'all') {
			rangeDays = Number(analyticsRange);
			const end = new Date();
			end.setHours(23, 59, 59, 999);
			const start = new Date();
			start.setDate(start.getDate() - (rangeDays - 1));
			start.setHours(0, 0, 0, 0);
			params.set('from', String(start.getTime()));
			params.set('to', String(end.getTime()));
			analyticsRangeNote.textContent = 'ช่วง ' + rangeDays + ' วันล่าสุด (ตามตัวกรองปัจจุบัน)';
		} else if (fromInput.value || toInput.value) {
			analyticsRangeNote.textContent = 'ใช้ช่วงวันที่จากตัวกรองด้านบน';
		} else {
			analyticsRangeNote.textContent = 'ข้อมูลทั้งหมดตามตัวกรองปัจจุบัน';
		}

		let res;
		try {
			res = await fetch('/admin/api/analytics?' + params.toString(), {
				credentials: 'same-origin',
				headers: { Accept: 'application/json' },
			});
		} catch {
			showError('เชื่อมต่อเซิร์ฟเวอร์เพื่อโหลดสถิติไม่สำเร็จ');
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
			showError('ไม่สามารถโหลดสถิติได้: ' + detail);
			return;
		}

		const ov = data.overview || {};
		anTotal.textContent = String(ov.total_messages ?? 0);
		anWithLinks.textContent = String(ov.messages_with_links ?? 0);
		anTotalLinks.textContent = String(ov.total_links ?? 0);
		anSenders.textContent = String(ov.unique_senders ?? 0);
		anPinned.textContent = String(ov.pinned_messages ?? 0);

		renderDailyChart(Array.isArray(data.daily) ? data.daily : [], rangeDays);

		const totalLinks = Number(ov.total_links ?? 0);
		domainSampleNote.textContent = data.domains_sampled ? '(คำนวณจาก 5,000 ข้อความล่าสุด)' : '';
		const domainRows = (Array.isArray(data.domains) ? data.domains : []).map((d) => {
			const pct = totalLinks > 0 ? Math.round((d.count / totalLinks) * 100) : 0;
			return {
				label: d.label,
				count: d.count,
				domain: d.domain,
				valueText: d.count + ' (' + pct + '%)',
				title: 'คลิกเพื่อกรองข้อความที่มี ' + d.label,
			};
		});
		renderBarList(
			domainChart,
			domainRows,
			'ยังไม่มีข้อมูลลิงก์',
			(i) => DOMAIN_COLORS[i % DOMAIN_COLORS.length],
			(row) => {
				if (row.domain !== 'other') {
					qInput.value = row.domain;
					onlyLinksInput.checked = true;
					currentPage = 1;
					setActiveTab('messages');
				}
			}
		);

		const senderRows = (Array.isArray(data.top_senders) ? data.top_senders : []).map((s) => {
			const name = s.sender_name || (s.sender_username ? '@' + s.sender_username : s.sender_id || 'ไม่ระบุชื่อ');
			return {
				label: name,
				count: s.message_count,
				senderFilter: s.sender_id || s.sender_username || s.sender_name || '',
				valueText: s.message_count + ' ข้อความ · ' + s.link_count + ' ลิงก์',
				title: 'คลิกเพื่อกรองเฉพาะผู้ส่ง ' + name,
			};
		});
		renderBarList(
			topSendersChart,
			senderRows,
			'ยังไม่มีข้อมูลผู้ส่ง',
			() => '#38bdf8',
			(row) => {
				if (row.senderFilter) {
					senderInput.value = row.senderFilter;
					currentPage = 1;
					setActiveTab('messages');
				}
			}
		);

		const chatRows = (Array.isArray(data.top_chats) ? data.top_chats : []).map((c) => {
			const name = c.chat_title || 'Chat ' + c.chat_id;
			return {
				label: name,
				count: c.message_count,
				chat_id: c.chat_id,
				chat_title: c.chat_title,
				valueText: c.message_count + ' ข้อความ · ' + c.link_count + ' ลิงก์',
				title: 'คลิกเพื่อกรองเฉพาะแชท ' + name,
			};
		});
		renderBarList(
			topChatsChart,
			chatRows,
			'ยังไม่มีข้อมูลแชท',
			() => '#34d399',
			(row) => {
				ensureSelectOption(chatSelect, row.chat_id, row.chat_title || 'Chat ' + row.chat_id);
				chatSelect.value = row.chat_id;
				currentPage = 1;
				setActiveTab('messages');
			}
		);
	}

	async function triggerExport(format) {
		clearError();
		clearNotice();
		const params = buildFilterQueryParams();
		params.set('format', format);
		const btn = format === 'csv' ? exportCsvBtn : exportJsonBtn;
		const origLabel = btn.textContent;
		btn.disabled = true;
		btn.textContent = 'กำลังเตรียมไฟล์...';

		try {
			const res = await fetch('/admin/api/export?' + params.toString(), {
				credentials: 'same-origin',
			});
			if (!res.ok) {
				let msg = 'HTTP ' + res.status;
				try {
					const errData = await res.json();
					if (errData && typeof errData.error === 'string') msg = errData.error;
				} catch {
					// ignore
				}
				throw new Error(msg);
			}

			const count = res.headers.get('X-Export-Count') || '0';
			const truncated = res.headers.get('X-Export-Truncated') === '1';
			const disposition = res.headers.get('Content-Disposition') || '';
			const match = disposition.match(/filename="([^"]+)"/);
			const filename = match ? match[1] : 'miyako-messages.' + format;

			const blob = await res.blob();
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = filename;
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 1000);

			if (truncated) {
				showNotice('ดาวน์โหลด ' + filename + ' แล้ว (' + count + ' รายการ — ข้อมูลเกินขีดจำกัดต่อครั้ง กรุณากรองช่วงวันที่ให้แคบลง)');
			} else {
				showNotice('ดาวน์โหลด ' + filename + ' เรียบร้อยแล้ว (' + count + ' รายการ)');
			}
		} catch (err) {
			showError('Export ล้มเหลว: ' + (err && err.message ? err.message : 'ไม่ทราบสาเหตุ'));
		} finally {
			btn.disabled = false;
			btn.textContent = origLabel;
		}
	}

	function applyDatePreset(preset) {
		const now = new Date();
		const toStr = formatLocalDateInput(now);
		const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
		if (preset === '7d') {
			start.setDate(start.getDate() - 6);
		} else if (preset === 'month') {
			start.setDate(1);
		}
		fromInput.value = formatLocalDateInput(start);
		toInput.value = toStr;
		currentPage = 1;
		if (activeTab === 'messages') {
			loadMessages();
		} else {
			loadAnalytics();
		}
	}

	// Wire events
	tabMessages.addEventListener('click', () => setActiveTab('messages'));
	tabAnalytics.addEventListener('click', () => setActiveTab('analytics'));
	exportCsvBtn.addEventListener('click', () => triggerExport('csv'));
	exportJsonBtn.addEventListener('click', () => triggerExport('json'));

	document.querySelectorAll('[data-preset]').forEach((btn) => {
		btn.addEventListener('click', () => applyDatePreset(btn.getAttribute('data-preset')));
	});

	document.querySelectorAll('.range-chip').forEach((btn) => {
		btn.addEventListener('click', () => {
			document.querySelectorAll('.range-chip').forEach((b) => b.classList.remove('active'));
			btn.classList.add('active');
			analyticsRange = btn.getAttribute('data-range') || '30';
			fromInput.value = '';
			toInput.value = '';
			loadAnalytics();
		});
	});

	filterForm.addEventListener('submit', (e) => {
		e.preventDefault();
		currentPage = 1;
		if (activeTab === 'messages') {
			loadMessages();
		} else {
			loadAnalytics();
		}
	});

	chatSelect.addEventListener('change', () => {
		currentPage = 1;
		if (activeTab === 'messages') loadMessages();
		else loadAnalytics();
	});

	tagSelect.addEventListener('change', () => {
		currentPage = 1;
		if (activeTab === 'messages') loadMessages();
		else loadAnalytics();
	});

	onlyLinksInput.addEventListener('change', () => {
		currentPage = 1;
		if (activeTab === 'messages') loadMessages();
		else loadAnalytics();
	});

	onlyPinnedInput.addEventListener('change', () => {
		currentPage = 1;
		if (activeTab === 'messages') loadMessages();
		else loadAnalytics();
	});

	resetBtn.addEventListener('click', () => {
		qInput.value = '';
		chatSelect.value = '';
		tagSelect.value = '';
		senderInput.value = '';
		fromInput.value = '';
		toInput.value = '';
		onlyLinksInput.checked = false;
		onlyPinnedInput.checked = false;
		currentPage = 1;
		clearNotice();
		if (activeTab === 'messages') loadMessages();
		else loadAnalytics();
	});

	refreshBtn.addEventListener('click', () => {
		clearNotice();
		loadFilterOptions();
		if (activeTab === 'messages') loadMessages();
		else loadAnalytics();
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

	editNoteInput.addEventListener('input', updateNoteCounter);
	editCancelBtn.addEventListener('click', closeEditModal);
	editModal.addEventListener('click', (e) => {
		if (e.target === editModal) closeEditModal();
	});
	document.addEventListener('keydown', (e) => {
		if (e.key === 'Escape' && !editModal.classList.contains('hidden')) {
			closeEditModal();
		}
	});

	editForm.addEventListener('submit', async (e) => {
		e.preventDefault();
		if (!editingItem) return;
		editModalError.textContent = '';
		editModalError.style.display = 'none';
		editSaveBtn.disabled = true;

		const payload = {
			tags: parseTagsInput(editTagsInput.value),
			note: editNoteInput.value.trim() === '' ? null : editNoteInput.value.trim(),
			is_pinned: editPinnedInput.checked,
		};

		try {
			await patchMessage(editingItem.id, payload);
			closeEditModal();
			showNotice('บันทึกการแก้ไขเรียบร้อยแล้ว');
			await Promise.all([loadMessages(), loadFilterOptions()]);
		} catch (err) {
			editModalError.textContent = 'บันทึกไม่สำเร็จ: ' + (err && err.message ? err.message : 'ไม่ทราบสาเหตุ');
			editModalError.style.display = 'block';
		} finally {
			editSaveBtn.disabled = false;
		}
	});

	// Initial load
	loadFilterOptions();
	loadMessages();
})();
</script>
</body>
</html>`;

export function renderDashboardHtml(): string {
	return DASHBOARD_HTML;
}
