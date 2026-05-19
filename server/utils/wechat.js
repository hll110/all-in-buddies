/**
 * 微信工具函数
 * 包含: JSSDK签名生成、分享配置、扫码处理
 */

const crypto = require('crypto');
const axios = require('axios');
require('dotenv').config();

let accessToken = '';
let ticket = '';
let tokenExpireTime = 0;
let ticketExpireTime = 0;

/**
 * 获取微信access_token
 */
async function getAccessToken() {
  const now = Date.now();
  if (accessToken && now < tokenExpireTime) {
    return accessToken;
  }

  try {
    const res = await axios.get('https://api.weixin.qq.com/cgi-bin/token', {
      params: {
        grant_type: 'client_credential',
        appid: process.env.WECHAT_APPID,
        secret: process.env.WECHAT_SECRET,
      },
    });

    if (res.data.access_token) {
      accessToken = res.data.access_token;
      tokenExpireTime = now + (res.data.expires_in - 200) * 1000;
      return accessToken;
    }
    throw new Error(res.data.errmsg || '获取access_token失败');
  } catch (err) {
    console.error('获取微信access_token失败:', err.message);
    throw err;
  }
}

/**
 * 获取JSAPI ticket
 */
async function getJsApiTicket() {
  const now = Date.now();
  if (ticket && now < ticketExpireTime) {
    return ticket;
  }

  try {
    const token = await getAccessToken();
    const res = await axios.get('https://api.weixin.qq.com/cgi-bin/ticket/getticket', {
      params: {
        access_token: token,
        type: 'jsapi',
      },
    });

    if (res.data.ticket) {
      ticket = res.data.ticket;
      ticketExpireTime = now + (res.data.expires_in - 200) * 1000;
      return ticket;
    }
    throw new Error(res.data.errmsg || '获取ticket失败');
  } catch (err) {
    console.error('获取微信ticket失败:', err.message);
    throw err;
  }
}

/**
 * 生成JSSDK配置
 * @param {string} url - 当前页面URL
 */
async function generateWxConfig(url) {
  try {
    const ticket = await getJsApiTicket();
    const nonceStr = Math.random().toString(36).substring(2, 15);
    const timestamp = Math.floor(Date.now() / 1000);
    const urlStr = url.split('#')[0];

    const string1 = `jsapi_ticket=${ticket}&noncestr=${nonceStr}&timestamp=${timestamp}&url=${urlStr}`;
    const signature = crypto.createHash('sha1').update(string1).digest('hex');

    return {
      appId: process.env.WECHAT_APPID,
      timestamp,
      nonceStr,
      signature,
      jsApiList: [
        'updateAppMessageShareData',
        'updateTimelineShareData',
        'onMenuShareAppMessage',
        'onMenuShareTimeline',
        'scanQRCode',
        'getLocation',
      ],
    };
  } catch (err) {
    console.error('生成微信配置失败:', err.message);
    throw err;
  }
}

/**
 * 获取微信用户信息
 * @param {string} code - 微信授权code
 */
async function getWechatUserInfo(code) {
  try {
    // 1. 获取access_token和openid
    const tokenRes = await axios.get('https://api.weixin.qq.com/sns/oauth2/access_token', {
      params: {
        appid: process.env.WECHAT_APPID,
        secret: process.env.WECHAT_SECRET,
        code,
        grant_type: 'authorization_code',
      },
    });

    if (tokenRes.data.errcode) {
      throw new Error(tokenRes.data.errmsg);
    }

    const { access_token, openid } = tokenRes.data;

    // 2. 获取用户信息
    const userRes = await axios.get('https://api.weixin.qq.com/sns/userinfo', {
      params: {
        access_token,
        openid,
        lang: 'zh_CN',
      },
    });

    if (userRes.data.errcode) {
      throw new Error(userRes.data.errmsg);
    }

    return {
      openid: userRes.data.openid,
      unionid: userRes.data.unionid,
      nickname: userRes.data.nickname,
      avatar: userRes.data.headimgurl,
      sex: userRes.data.sex,
    };
  } catch (err) {
    console.error('获取微信用户信息失败:', err.message);
    throw err;
  }
}

/**
 * 生成分享数据
 */
function generateShareData(roomCode, hostNickname) {
  const url = `${process.env.CLIENT_URL || ''}/room/${roomCode}`;
  return {
    title: `${hostNickname} 邀请你加入德州扑克`,
    desc: '房间号: ' + roomCode + '，快来一起打牌吧！',
    link: url,
    imgUrl: `${process.env.CLIENT_URL || ''}/assets/poker-share.png`,
  };
}

module.exports = {
  getAccessToken,
  getJsApiTicket,
  generateWxConfig,
  getWechatUserInfo,
  generateShareData,
};
