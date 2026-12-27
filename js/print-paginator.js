(function (global) {
    'use strict';

    const DEFAULT_CONFIG = {
        inlineThreshold: 20,
        minWeightWarning: 20,
        printThermalAttachment: true
    };

    const PAPER_PROFILES = {
        '107mm': {
            widthMm: 100,
            heightMm: 297,
            marginMm: 4,
            cellWidthMm: 18,
            rowHeightMm: 7.5,
            headerHeightMm: 28,
            footerHeightMm: 18,
            isThermal: true,
            fontSize: '18px',
            headerFontSize: '13px',
            label: 'Thermal 107mm'
        },
        '80mm': {
            widthMm: 72,
            heightMm: 297,
            marginMm: 3,
            cellWidthMm: 16,
            rowHeightMm: 7.5,
            headerHeightMm: 28,
            footerHeightMm: 18,
            isThermal: true,
            fontSize: '14px',
            headerFontSize: '12px',
            label: 'Thermal 80mm'
        },
        'a5': {
            widthMm: 148,
            heightMm: 210,
            marginMm: 8,
            cellWidthMm: 24,
            rowHeightMm: 7.5,
            headerHeightMm: 34,
            footerHeightMm: 20,
            isThermal: false,
            fontSize: '11.5pt',
            headerFontSize: '9pt',
            label: 'A5'
        },
        'a4': {
            widthMm: 210,
            heightMm: 297,
            marginMm: 10,
            cellWidthMm: 25,
            rowHeightMm: 7.5,
            headerHeightMm: 34,
            footerHeightMm: 20,
            isThermal: false,
            fontSize: '11.5pt',
            headerFontSize: '9pt',
            label: 'A4'
        }
    };

    const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

    const PrintPaginator = {
        DEFAULT_CONFIG,
        PAPER_PROFILES,
        _state: { pages: [], pageIndex: 0 },

        beginPrint() {
            this._state = { pages: [], pageIndex: 0 };
        },

        getProfile(printerType) {
            return PAPER_PROFILES[printerType] || PAPER_PROFILES['107mm'];
        },

        computeGrid(printerType, overrides = {}) {
            const profile = this.getProfile(printerType);
            const widthMm = Number(overrides.widthMm) || profile.widthMm;
            const heightMm = Number(overrides.heightMm) || profile.heightMm;
            const marginMm = Number(overrides.marginMm) || profile.marginMm;
            const printableWidth = Math.max(profile.cellWidthMm, widthMm - marginMm * 2);
            const printableHeight = Math.max(
                profile.rowHeightMm,
                heightMm - marginMm * 2 - profile.headerHeightMm - profile.footerHeightMm
            );

            const colsPerRow = Math.max(1, Math.floor(printableWidth / profile.cellWidthMm));
            const rowsPerPage = Math.max(1, Math.floor(printableHeight / profile.rowHeightMm));

            return {
                colsPerRow,
                rowsPerPage,
                itemsPerPage: colsPerRow * rowsPerPage,
                profile
            };
        },

        normalizeWeights(rawWeights, minWeightWarning) {
            if (!Array.isArray(rawWeights)) return [];
            const threshold = Number.isFinite(Number(minWeightWarning)) ? Number(minWeightWarning) : DEFAULT_CONFIG.minWeightWarning;
            const result = [];
            for (let i = 0; i < rawWeights.length; i++) {
                const w = Number(rawWeights[i]);
                if (!Number.isFinite(w) || w <= 0) continue;
                result.push({
                    seq: result.length + 1,
                    weight: round2(w),
                    isLow: w < threshold
                });
            }
            return result;
        },

        paginateWeights(rawWeights, options = {}) {
            this.beginPrint();
            const printerType = options.printerType || '107mm';
            const inlineThreshold = Number.isFinite(Number(options.inlineThreshold))
                ? Math.max(0, parseInt(options.inlineThreshold, 10))
                : DEFAULT_CONFIG.inlineThreshold;
            const minWeightWarning = Number.isFinite(Number(options.minWeightWarning))
                ? Number(options.minWeightWarning)
                : DEFAULT_CONFIG.minWeightWarning;
            const printThermalAttachment = options.printThermalAttachment !== undefined
                ? Boolean(options.printThermalAttachment)
                : DEFAULT_CONFIG.printThermalAttachment;

            const grid = this.computeGrid(printerType, options.bounds);
            const items = this.normalizeWeights(rawWeights, minWeightWarning);
            const totalBaskets = items.length;
            const totalWeight = round2(items.reduce((sum, x) => sum + x.weight, 0));

            const isThermal = grid.profile.isThermal;
            const shouldAttach = totalBaskets > inlineThreshold && (!isThermal || printThermalAttachment);

            if (!shouldAttach || totalBaskets === 0) {
                const inlineRows = [];
                for (let i = 0; i < items.length; i += grid.colsPerRow) {
                    inlineRows.push(items.slice(i, i + grid.colsPerRow));
                }
                return {
                    mode: 'inline',
                    totalBaskets,
                    totalWeight,
                    totalPages: 1,
                    colsPerRow: grid.colsPerRow,
                    rowsPerPage: grid.rowsPerPage,
                    profile: grid.profile,
                    inlineRows,
                    pages: [],
                    summaryNote: ''
                };
            }

            const pages = [];
            for (let start = 0; start < items.length; start += grid.itemsPerPage) {
                const slice = items.slice(start, Math.min(start + grid.itemsPerPage, items.length));
                if (slice.length === 0) continue;
                const rows = [];
                for (let r = 0; r < slice.length; r += grid.colsPerRow) {
                    rows.push(slice.slice(r, r + grid.colsPerRow));
                }
                const pageWeightSum = round2(slice.reduce((sum, x) => sum + x.weight, 0));
                pages.push({
                    pageNumber: pages.length + 2,
                    startSeq: slice[0].seq,
                    endSeq: slice[slice.length - 1].seq,
                    basketCount: slice.length,
                    pageWeightSum,
                    rows
                });
            }

            const totalPages = 1 + pages.length;
            pages.forEach((p) => { p.totalPages = totalPages; });
            this._state.pages = pages;

            const summaryNote = pages.length === 1
                ? `ดูรายละเอียดน้ำหนักตะกร้าในหน้า 2 (${totalBaskets} ใบ)`
                : `ดูรายละเอียดน้ำหนักตะกร้าในหน้า 2–${totalPages} (${totalBaskets} ใบ)`;

            return {
                mode: 'attachment',
                totalBaskets,
                totalWeight,
                totalPages,
                colsPerRow: grid.colsPerRow,
                rowsPerPage: grid.rowsPerPage,
                profile: grid.profile,
                inlineRows: [],
                pages,
                summaryNote
            };
        },

        formatNum(w) {
            const n = Number(w) || 0;
            return n % 1 === 0 ? n.toString() : n.toFixed(1);
        },

        renderWeightGridHtml(itemsOrRows, colsPerRow, options = {}) {
            const isThermal = Boolean(options.isThermal);
            const fontSize = options.fontSize || (isThermal ? '18px' : '11.5pt');
            const headerFontSize = options.headerFontSize || (isThermal ? '13px' : '9pt');
            const borderColor = isThermal ? '#000' : '#9ca3af';
            const minWeightWarning = Number.isFinite(Number(options.minWeightWarning))
                ? Number(options.minWeightWarning)
                : DEFAULT_CONFIG.minWeightWarning;
            const cols = Math.max(1, parseInt(colsPerRow, 10) || 5);

            let rows = [];
            if (Array.isArray(itemsOrRows) && itemsOrRows.length > 0) {
                if (Array.isArray(itemsOrRows[0])) {
                    rows = itemsOrRows;
                } else {
                    const normalized = this.normalizeWeights(itemsOrRows, minWeightWarning);
                    for (let i = 0; i < normalized.length; i += cols) {
                        rows.push(normalized.slice(i, i + cols));
                    }
                }
            }
            if (rows.length === 0) return '';

            const colWidthPct = (100 / cols).toFixed(2);
            const totalCount = rows.reduce((sum, r) => sum + r.length, 0);
            const showHeader = options.showHeader !== false;

            const rowsHtml = rows.map((chunk, rowIdx) => {
                const isFifthRow = (rowIdx + 1) % 5 === 0 && rowIdx !== rows.length - 1;
                const rowStyle = isFifthRow ? `border-bottom: 1px solid ${borderColor};` : '';
                let cellsHtml = '';
                for (let j = 0; j < cols; j++) {
                    if (j < chunk.length) {
                        const cell = chunk[j];
                        const w = typeof cell === 'object' ? cell.weight : Number(cell);
                        cellsHtml += `<td style="width:${colWidthPct}%; text-align:right; padding:3px 6px 3px 2px; font-family:'SFMono-Regular',Consolas,'Courier New',monospace; font-variant-numeric:tabular-nums; font-size:${fontSize}; font-weight:700; color:#000; line-height:1.25; white-space:nowrap;">${this.formatNum(w)}</td>`;
                    } else {
                        cellsHtml += `<td style="width:${colWidthPct}%; padding:3px 6px 3px 2px;"></td>`;
                    }
                }
                return `<tr style="${rowStyle}">${cellsHtml}</tr>`;
            }).join('');

            const headerHtml = showHeader
                ? `<div style="font-size:${headerFontSize}; font-weight:700; color:#000; margin-bottom:2px;">น้ำหนักตะกร้า (${totalCount} ใบ) (กก.)</div>`
                : '';

            return `
                <div style="margin:4px 0; width:100%; box-sizing:border-box;">
                    ${headerHtml}
                    <table style="width:100%; table-layout:fixed; border-collapse:collapse; margin:0; padding:0;">
                        <tbody>${rowsHtml}</tbody>
                    </table>
                </div>
            `;
        },

        renderAttachmentPagesHtml(plan, meta, options = {}) {
            if (!plan || plan.mode !== 'attachment' || !Array.isArray(plan.pages) || plan.pages.length === 0) {
                return '';
            }
            const isThermal = plan.profile.isThermal;
            const pageWidth = `${plan.profile.widthMm}mm`;
            const padding = isThermal ? '4mm' : '8mm';
            const minWeightWarning = options.minWeightWarning;
            const safeMeta = meta || {};

            return plan.pages.map((page) => {
                const gridHtml = this.renderWeightGridHtml(page.rows, plan.colsPerRow, {
                    isThermal,
                    fontSize: plan.profile.fontSize,
                    headerFontSize: plan.profile.headerFontSize,
                    minWeightWarning,
                    showHeader: false
                });

                return `
                    <div class="print-attachment-page" style="page-break-before:always; break-before:page; width:${pageWidth}; margin:0 auto; padding:${padding}; box-sizing:border-box; background:#fff; color:#000; font-family:'Prompt',sans-serif;">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid ${isThermal ? '#000' : '#059669'}; padding-bottom:4px; margin-bottom:6px;">
                            <div>
                                <div style="font-size:${isThermal ? '16px' : '12pt'}; font-weight:700; color:${isThermal ? '#000' : '#059669'};">ใบแนบรายละเอียดน้ำหนักตะกร้า (กก.)</div>
                                <div style="font-size:${isThermal ? '13px' : '8.5pt'}; color:#111827;">เลขที่บิล: <b>${safeMeta.invoiceId || '-'}</b> | วันที่: ${safeMeta.date || '-'}</div>
                                <div style="font-size:${isThermal ? '13px' : '8.5pt'}; color:#111827;">ลูกค้า: <b>${safeMeta.customerName || '-'}</b></div>
                            </div>
                            <div style="text-align:right; font-size:${isThermal ? '14px' : '10pt'}; font-weight:700; white-space:nowrap;">
                                หน้า ${page.pageNumber}/${page.totalPages}
                            </div>
                        </div>
                        <div style="font-size:${isThermal ? '13px' : '9pt'}; color:#111827; margin-bottom:4px; display:flex; justify-content:space-between;">
                            <span>ตะกร้าที่ ${page.startSeq}–${page.endSeq} (${page.basketCount} ใบ)</span>
                            <span>หน่วย: <b>กก.</b></span>
                        </div>
                        ${gridHtml}
                        <div style="border-top:2px solid #000; margin-top:8px; padding-top:6px; display:flex; justify-content:space-between; font-size:${isThermal ? '15px' : '10.5pt'}; font-weight:700;">
                            <span>รวมหน้านี้ (${page.basketCount} ใบ):</span>
                            <span style="font-family:'SFMono-Regular',Consolas,'Courier New',monospace; font-variant-numeric:tabular-nums;">${page.pageWeightSum.toLocaleString('th-TH', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} กก.</span>
                        </div>
                    </div>
                `;
            }).join('');
        }
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = PrintPaginator;
    }
    global.PrintPaginator = PrintPaginator;
})(typeof window !== 'undefined' ? window : globalThis);
