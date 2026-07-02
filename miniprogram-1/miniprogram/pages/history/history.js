Page({
  data: {
    history: [],
  },

  onLoad() {
    this.loadHistory();
  },

  onShow() {
    this.loadHistory();
  },

  loadHistory() {
    const db = wx.cloud.database();
    db.collection('health_records')
      .orderBy('createTime', 'desc')
      .limit(50)
      .get({
        success: (res) => {
          const history = res.data.map(item => {
            const date = new Date(item.createTime);
            return {
              ...item,
              dateStr: `${date.getMonth() + 1}月${date.getDate()}日 ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`,
            };
          });
          this.setData({ history });
        },
        fail: () => {
          wx.showToast({ title: '加载失败', icon: 'none' });
        }
      });
  },

  onClearHistory() {
    wx.showModal({
      title: '确认清空',
      content: '确定要清空所有计算历史吗？',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '清空中...' });
          
          const db = wx.cloud.database();
          
          // 先查询所有记录
          db.collection('health_records').field({ _id: true }).get({
            success: (queryRes) => {
              const ids = queryRes.data.map(item => item._id);
              
              if (ids.length === 0) {
                wx.hideLoading();
                this.setData({ history: [] });
                wx.showToast({ title: '已清空', icon: 'success' });
                return;
              }
              
              // 逐个删除
              const promises = ids.map(id => 
                db.collection('health_records').doc(id).remove()
              );
              
              Promise.all(promises).then(() => {
                wx.hideLoading();
                this.setData({ history: [] });
                wx.showToast({ title: '已清空', icon: 'success' });
              }).catch(() => {
                wx.hideLoading();
                wx.showToast({ title: '清空失败', icon: 'none' });
              });
            },
            fail: () => {
              wx.hideLoading();
              wx.showToast({ title: '清空失败', icon: 'none' });
            }
          });
        }
      }
    });
  },
});
