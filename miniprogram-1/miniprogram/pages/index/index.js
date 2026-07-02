// 主胰岛素列表（不含预混）
const MAIN_INSULINS = [
  { id: 'aspart', name: '门冬胰岛素', type: 'rapid', rule: '1800' },
  { id: 'lispro', name: '赖脯胰岛素', type: 'rapid', rule: '1800' },
  { id: 'glulisine', name: '谷赖胰岛素', type: 'rapid', rule: '1800' },
  { id: 'lisetta', name: '利舒胰岛素', type: 'rapid', rule: '1800' },
  { id: 'rhi', name: '重组人胰岛素', type: 'short', rule: '1500' },
  { id: 'porcine', name: '猪源短效胰岛素', type: 'short', rule: '1500' },
  { id: 'other', name: '+ 其他', type: 'custom', rule: '' },
];

Page({
  data: {
    // 第一区：TDD & 补打类型
    tddSourceIndex: 0,
    tddSources: ['有医嘱', '无医嘱（估算）'],
    tddValue: '',
    injectionTypeIndex: 0,
    injectionTypes: ['高血糖校正量', '基础调整'],

    // 糖尿病类型（无医嘱时显示）
    dmTypeIndex: 0,
    dmTypes: ['1型糖尿病', '2型糖尿病', '妊娠期糖尿病'],

    // 第二区：基本信息 & 血糖
    weight: '',
    currentBloodSugar: '',
    targetBloodSugar: '',

    // 第三区：胰岛素选择（仅高血糖校正量）
    mainInsulinList: MAIN_INSULINS,
    insulinIndex: 0,

    // 自定义胰岛素
    showCustomInput: false,
    insulinTypes: ['短效胰岛素', '速效胰岛素'],
    insulinTypeIndex: 0,
    customInsulin: '',

    // 计算结果
    showResult: false,
    bloodSugarDiff: 0,
    estimatedTDD: 0,
    insulinDose: 0,
    insulinDoseRounded: 0,
    calculationBasis: '',

    currentInsulin: MAIN_INSULINS[0],
  },

  onLoad() {
    this.loadCustomInsulins();
  },

  // 从本地存储加载用户之前保存的自定义胰岛素
  loadCustomInsulins() {
    try {
      const saved = wx.getStorageSync('custom_insulins');
      if (saved && saved.length > 0) {
        this.mergeInsulinList(saved);
      }
    } catch (e) { /* 忽略 */ }
  },

  mergeInsulinList(customList) {
    const customItems = customList.map((item, index) => ({
      id: `custom_${index}`,
      name: item.name,
      type: item.type,
      rule: item.rule,
      isCustom: true,
    }));

    // 插入到"其他"选项之前
    const insertIndex = MAIN_INSULINS.length - 1;
    const merged = [
      ...MAIN_INSULINS.slice(0, insertIndex),
      ...customItems,
      MAIN_INSULINS[insertIndex],
    ];

    this.setData({ mainInsulinList: merged });
  },

  // 保存自定义胰岛素到本地存储
  saveCustomInsulin(insulin) {
    try {
      let saved = wx.getStorageSync('custom_insulins') || [];
      // 去重：按名称
      saved = saved.filter(item => item.name !== insulin.name);
      saved.unshift(insulin);
      if (saved.length > 10) saved = saved.slice(0, 10);
      wx.setStorageSync('custom_insulins', saved);
      this.mergeInsulinList(saved);
    } catch (e) { /* 忽略 */ }
  },

  // ========== 输入事件 ==========
  onWeightInput(e) {
    this.setData({ weight: e.detail.value, showResult: false });
  },
  onCurrentBloodSugarInput(e) {
    this.setData({ currentBloodSugar: e.detail.value, showResult: false });
  },
  onTargetBloodSugarInput(e) {
    this.setData({ targetBloodSugar: e.detail.value, showResult: false });
  },
  onTddValueInput(e) {
    this.setData({ tddValue: e.detail.value, showResult: false });
  },
  onInjectionTypeChange(e) {
    this.setData({ injectionTypeIndex: Number(e.detail.value), showResult: false });
  },
  onTddSourceChange(e) {
    this.setData({ tddSourceIndex: Number(e.detail.value), showResult: false });
  },
  onDmTypeChange(e) {
    this.setData({ dmTypeIndex: Number(e.detail.value), showResult: false });
  },

  onInsulinChange(e) {
    const index = Number(e.detail.value);
    const selected = this.data.mainInsulinList[index];

    if (selected.id === 'other') {
      this.setData({
        insulinIndex: index,
        showCustomInput: true,
        currentInsulin: null,
        showResult: false,
      });
    } else {
      this.setData({
        insulinIndex: index,
        showCustomInput: false,
        currentInsulin: selected,
        showResult: false,
      });
    }
  },

  onInsulinTypeChange(e) {
    this.setData({ insulinTypeIndex: Number(e.detail.value), showResult: false });
  },
  onCustomInsulinInput(e) {
    this.setData({ customInsulin: e.detail.value, showResult: false });
  },

  goToHistory() {
    wx.navigateTo({ url: '/pages/history/history' });
  },

  // ========== 核心计算 ==========
  onCalculate() {
    const {
      weight, currentBloodSugar, targetBloodSugar,
      tddSourceIndex, tddValue, dmTypeIndex, injectionTypeIndex,
      currentInsulin, customInsulin, insulinTypeIndex,
    } = this.data;

    // 验证体重
    const weightNum = parseFloat(weight);
    if (!weightNum || weightNum < 20 || weightNum > 200) {
      wx.showToast({ title: '体重范围: 20-200kg', icon: 'none' });
      return;
    }

    // 验证目前血糖
    const currentBs = parseFloat(currentBloodSugar);
    if (!currentBs || currentBs < 2.0 || currentBs > 35.0) {
      wx.showToast({ title: '当前血糖: 2.0-35.0 mmol/L', icon: 'none' });
      return;
    }

    const isBasal = injectionTypeIndex !== 0;

    // 验证目标血糖（仅高血糖校正量需要）
    let targetBs = 0;
    if (!isBasal) {
      targetBs = parseFloat(targetBloodSugar);
      if (!targetBs || targetBs < 4.0 || targetBs > 12.0) {
        wx.showToast({ title: '控制目标: 4.0-12.0 mmol/L', icon: 'none' });
        return;
      }
    }

    const bsDiff = isBasal ? null : currentBs - targetBs;

    // ===== 计算 TDD =====
    let tdd;
    if (tddSourceIndex === 0) {
      tdd = parseFloat(tddValue);
      if (!tdd || tdd < 10 || tdd > 200) {
        wx.showToast({ title: 'TDD范围: 10-200 单位/天', icon: 'none' });
        return;
      }
    } else {
      // 无医嘱：按体重估算
      if (dmTypeIndex === 0 || dmTypeIndex === 2) {
        tdd = weightNum * 0.5; // 1型 / 妊娠期
      } else {
        tdd = weightNum * 0.7; // 2型
      }
    }

    let dose = 0;
    let basis = '';
    let insulinName = '-';
    let insulinType = '-';
    let insulinRule = '-';

    if (injectionTypeIndex === 0) {
      // ===== 高血糖校正量：1500/1800 法则 =====
      if (currentInsulin) {
        insulinRule = currentInsulin.rule;
        insulinName = currentInsulin.name;
        insulinType = currentInsulin.type;
      } else {
        // 自定义胰岛素
        if (!customInsulin) {
          wx.showToast({ title: '请输入胰岛素名称', icon: 'none' });
          return;
        }
        insulinName = customInsulin;
        if (insulinTypeIndex === 0) {
          insulinRule = '1500';
          insulinType = 'short';
        } else {
          insulinRule = '1800';
          insulinType = 'rapid';
        }
      }

      if (bsDiff <= 0) {
        dose = 0;
        basis = `血糖不高于目标，无需追加胰岛素（差值${bsDiff.toFixed(1)} mmol/L）`;
      } else {
        const isf = parseFloat(insulinRule) / tdd / 18;
        dose = bsDiff * tdd * 18 / parseFloat(insulinRule);
        basis = `${insulinRule}法则（ISF≈${isf.toFixed(1)}）：差值${bsDiff.toFixed(1)} × TDD${tdd.toFixed(1)} × 18 ÷ ${insulinRule}`;
      }
    } else {
      // ===== 基础调整：FPG 空腹血糖方案（每3天调整1次） =====
      const fpg = currentBs;
      if (fpg < 4.4) {
        dose = -2;
        basis = `FPG空腹血糖方案：${fpg} < 4.4 mmol/L → 建议减少2单位（每3天调整1次）`;
      } else if (fpg <= 6.1) {
        dose = 0;
        basis = `FPG空腹血糖方案：${fpg} 在 4.4~6.1 mmol/L → 无需调整`;
      } else if (fpg <= 7.8) {
        dose = 2;
        basis = `FPG空腹血糖方案：${fpg} 在 6.2~7.8 mmol/L → 建议增加2单位（每3天调整1次）`;
      } else if (fpg <= 9.9) {
        dose = 2;
        basis = `FPG空腹血糖方案：${fpg} 在 7.9~9.9 mmol/L → 建议增加2单位（每3天调整1次）`;
      } else {
        dose = 2;
        basis = `FPG空腹血糖方案：${fpg} ≥ 10.0 mmol/L → 建议增加2单位（每3天调整1次）`;
      }
    }

    // 保留小数点后一位，不做四舍五入
    const doseDisplay = dose.toFixed(1);
    const doseAbs = Math.abs(parseFloat(doseDisplay));
    const doseDirection = dose >= 0 ? '补充' : '减少';

    const isBasalMode = injectionTypeIndex !== 0;
    const adjustedTotalTDD = isBasalMode ? (tdd + dose).toFixed(1) : '';

    this.setData({
      showResult: true,
      bloodSugarDiff: isBasalMode ? '-' : bsDiff.toFixed(1),
      estimatedTDD: tdd.toFixed(1),
      insulinDose: doseDisplay,
      doseAbs: doseAbs.toFixed(1),
      doseDirection: doseDirection,
      calculationBasis: basis,
      isBasalMode: isBasalMode,
      adjustedTotalTDD: adjustedTotalTDD,
    });

    // 暂存计算结果，供"保存并清空"使用
    this.pendingRecord = {
      weight: weightNum,
      currentBs,
      targetBs,
      bsDiff,
      tdd,
      insulinName,
      insulinType,
      insulinRule,
      insulinDose: dose,
    };
  },

  // ========== 保存并清空 ==========
  onSaveAndReset() {
    if (!this.pendingRecord) {
      wx.showToast({ title: '请先计算', icon: 'none' });
      return;
    }

    const {
      weight, currentBs, targetBs, bsDiff, tdd,
      insulinName, insulinType, insulinRule, insulinDose,
    } = this.pendingRecord;

    const {
      tddSourceIndex, tddValue, dmTypeIndex,
      injectionTypeIndex, customInsulin, insulinTypeIndex,
    } = this.data;

    // 保存自定义胰岛素到本地存储（下次打开即可在列表中选择）
    if (!this.data.currentInsulin && customInsulin) {
      const rule = insulinTypeIndex === 0 ? '1500' : '1800';
      const type = insulinTypeIndex === 0 ? 'short' : 'rapid';
      this.saveCustomInsulin({
        name: customInsulin,
        type: type,
        rule: rule,
      });
    }

    wx.showLoading({ title: '保存中...' });

    const db = wx.cloud.database();
    db.collection('health_records').add({
      data: {
        weight: Number(weight),
        currentBloodSugar: Number(currentBs),
        targetBloodSugar: targetBs ? Number(targetBs) : null,
        bloodSugarDiff: bsDiff != null ? Number(bsDiff.toFixed(1)) : null,
        insulinName,
        insulinType,
        insulinRule,
        insulinDose: Number(insulinDose.toFixed(1)),
        insulinDoseRounded: Number(insulinDose.toFixed(1)),
        injectionType: this.data.injectionTypes[injectionTypeIndex],
        tddSource: tddSourceIndex === 0 ? '医嘱' : '估算',
        tddValue: tddSourceIndex === 0 ? Number(tddValue) : Number(tdd.toFixed(1)),
        dmType: this.data.dmTypes[dmTypeIndex],
        createTime: db.serverDate(),
      },
      success: () => {
        wx.hideLoading();
        wx.showToast({ title: '已保存', icon: 'success' });

        this.setData({
          weight: '',
          currentBloodSugar: '',
          targetBloodSugar: '',
          tddValue: '',
          customInsulin: '',
          showResult: false,
          showCustomInput: false,
          insulinIndex: 0,
          currentInsulin: this.data.mainInsulinList[0],
        });

        this.pendingRecord = null;
      },
      fail: (err) => {
        wx.hideLoading();
        wx.showToast({ title: '保存失败', icon: 'none' });
        console.error(err);
      },
    });
  },
});
