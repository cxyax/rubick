import { LocalDb } from '@/core';
import { app } from 'electron';

const dbInstance = new LocalDb(app.getPath('userData'));
dbInstance.init();

export default class DBInstance {
  public currentPlugin: null | any = null;
  private DBKEY = 'RUBICK_DB_DEFAULT';
  private DB_INFO_KET = 'RUBICK_PLUGIN_INFO';

  protected dbKey(_event?: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent) {
    return this.DBKEY;
  }

  public async dbPut({ data }, _window?, event?) {
    const key = this.dbKey(event);
    // 记录插件有哪些 dbkey，用于后续的数据同步
    if (key === this.DBKEY && this.currentPlugin?.name) {
      let dbInfo: any = await dbInstance.get(this.DBKEY, this.DB_INFO_KET);
      if (!dbInfo) {
        dbInfo = { data: [], _id: this.DB_INFO_KET };
      }
      const item = dbInfo.data.find(
        (it) => it.name === this.currentPlugin.name
      );
      if (item) {
        !item.keys.includes(data.data._id) && item.keys.push(data.data._id);
      } else {
        dbInfo.data.push({
          name: this.currentPlugin.name,
          keys: [data.data._id],
        });
      }
      dbInstance.put(this.DBKEY, dbInfo);
    }
    return dbInstance.put(key, data.data);
  }

  public dbGet({ data }, _window?, event?) {
    return dbInstance.get(this.dbKey(event), data.id);
  }

  public dbRemove({ data }, _window?, event?) {
    return dbInstance.remove(this.dbKey(event), data.doc);
  }

  public dbBulkDocs({ data }, _window?, event?) {
    return dbInstance.bulkDocs(this.dbKey(event), data.docs);
  }

  public dbAllDocs({ data }, _window?, event?) {
    return dbInstance.allDocs(this.dbKey(event), data.key);
  }

  public dbDump({ data }) {
    return dbInstance.dumpDb(data.target);
  }

  public dbImport({ data }) {
    return dbInstance.importDb(data.target);
  }

  public dbPostAttachment({ data }, _window?, event?) {
    const { docId, attachment, type } = data;
    return dbInstance.postAttachment(this.dbKey(event), docId, attachment, type);
  }

  public dbGetAttachment({ data }, _window?, event?) {
    return dbInstance.getAttachment(this.dbKey(event), data.docId);
  }

  public async dbGetAttachmentType({ data }, _window?, event?) {
    const res: any = await this.dbGet({ data: { id: data.docId } }, _window, event);
    if (!res || !res._attachments) return null;
    const result = res._attachments[0];
    return result ? result.content_type : null;
  }
}
