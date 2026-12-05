import { createApp } from 'vue';
import {
  Button,
  List,
  Spin,
  Input,
  Avatar,
  Tag,
  ConfigProvider,
  Row,
  Col,
  Divider,
} from 'ant-design-vue';
import App from './App.vue';
import { launcherConfig, refreshLauncherConfig } from './confOp';

import 'ant-design-vue/dist/antd.variable.min.css';

ConfigProvider.config({
  theme: launcherConfig.value.perf.custom || {},
});

window.rubick.changeTheme = () => {
  refreshLauncherConfig();
  ConfigProvider.config({
    theme: launcherConfig.value.perf.custom || {},
  });
};

createApp(App)
  .use(Button)
  .use(List)
  .use(Spin)
  .use(Input)
  .use(Avatar)
  .use(Tag)
  .use(Row)
  .use(Col)
  .use(Divider)
  .mount('#app');
