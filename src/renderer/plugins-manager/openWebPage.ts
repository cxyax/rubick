/**
 * @module 为启动器输入和剪贴板文本提供网页快开操作，仅在用户选中后调用系统默认浏览器。
 */
import { ipcRenderer, shell } from 'electron';
import { message } from 'ant-design-vue';
import { SearchRank } from '@/common/utils/launcherSearch';
import { launcherConfig } from '../confOp';

/** 识别单条网页地址，保留显式协议、端口及路径，排除普通文本、文件路径和带凭据的地址。 */
function resolveWebAddress(input: string): string | undefined {
  const text = input.trim();
  if (!text || /[\s\\]/.test(text)) return;
  const explicit = /^https?:\/\//i.test(text);
  const authority = text.replace(/^https?:\/\//i, '').split(/[/?#]/, 1)[0];
  if (!authority || /[@%]/.test(authority) || authority.endsWith(':')) return;

  // 无协议时只接收域名、完整 IP 和 localhost，避免将搜索词或短数字当作主机。
  const host = authority.replace(/:\d+$/, '');
  const address = /^(?:localhost|(?:\d{1,3}\.){3}\d{1,3}|\[[a-f\d:.]+\])$/i.test(host);
  if (!explicit && !address && !host.includes('.')) return;
  try {
    const protocol = address ? 'http://' : 'https://';
    const url = new URL(explicit ? text : protocol + text);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
    // URL 已将国际化域名转换成 ASCII，再检查域名各段，拒绝版本号等非网址输入。
    if (!explicit && !address &&
        !/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+(?:[a-z]{2,63}|xn--[a-z\d-]{1,59})$/i.test(url.hostname)) return;
    return url.href;
  } catch {
    // 输入中的端口或主机可能尚未写完，保留其他搜索结果。
    return;
  }
}

/** 创建可通过回车、快捷键或点击执行的操作，网址不进入插件使用记录。 */
export function webPageOption(input: string) {
  const url = resolveWebAddress(input);
  if (!url) return;
  const english = launcherConfig.value.perf.common.lang === 'en-US';
  return {
    /** 搜索面板中可选择的网页操作。 */
    name: english ? 'Open in Browser' : '打开网页',
    /** 使用现有链接图标，避免检索时向目标网站发起请求。 */
    icon: require('../assets/link.png'),
    /** 展示即将交给浏览器的完整地址。 */
    desc: url,
    /** 网址操作排在通用文本插件之前。 */
    rank: SearchRank.WebPage,
    /** 沿用启动器工具类操作的筛选分组。 */
    resultCategory: 'plugin' as const,
    /** 只打开本次结果已校验的地址，失败时保留输入供用户修改。 */
    click: async () => {
      try {
        // 由系统选择浏览器，不执行命令行，也不再次读取剪贴板。
        await shell.openExternal(url);
        ipcRenderer.send('msg-trigger', { type: 'hideMainWindow' });
      } catch {
        message.error(english ? 'Could not open the page in your default browser.' : '无法打开网页，请检查网址和默认浏览器设置。');
      }
    },
  };
}
