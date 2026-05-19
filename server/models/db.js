/**
 * 内存数据库替代 (无需安装，即开即用)
 * 用于快速演示，重启后数据丢失
 */

const fs = require('fs');
const path = require('path');

const DB_FILE = path.join(__dirname, '../../data/db.json');

let tables = {};
let autoIncrement = {};

// 尝试从文件加载
function loadFromFile() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      tables = data.tables || {};
      autoIncrement = data.autoIncrement || {};
    }
  } catch (e) {
    tables = {};
    autoIncrement = {};
  }
}

function saveToFile() {
  try {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify({ tables, autoIncrement }, null, 2));
  } catch (e) {}
}

loadFromFile();

function query(sql, params = []) {
  return new Promise((resolve, reject) => {
    try {
      const trimmed = sql.trim().toLowerCase();
      
      // SELECT
      if (trimmed.startsWith('select')) {
        const fromMatch = trimmed.match(/from\s+(\w+)/);
        const table = fromMatch ? fromMatch[1] : null;
        if (!table) { resolve([]); return; }
        
        let rows = tables[table] || [];
        
        // WHERE解析 (简化版)
        const whereMatch = trimmed.match(/where\s+(.+?)(?:order|limit|group|$)/);
        if (whereMatch) {
          const whereStr = whereMatch[1];
          rows = rows.filter(row => {
            // 简单等于判断
            const eqMatches = whereStr.match(/(\w+)\s*=\s*\?/g);
            if (eqMatches) {
              let paramIdx = 0;
              for (const em of eqMatches) {
                const col = em.match(/(\w+)\s*=/)?.[1];
                if (col && row[col] != params[paramIdx]) return false;
                paramIdx++;
              }
            }
            // status != ? 处理
            const neqMatch = whereStr.match(/(\w+)\s*!=\s*\?/);
            if (neqMatch) {
              const col = neqMatch[1];
              const neqIdx = params.length - 1;
              if (row[col] == params[neqIdx]) return false;
            }
            return true;
          });
        }
        
        // ORDER BY
        const orderMatch = trimmed.match(/order by\s+(\w+)\s*(desc)?/);
        if (orderMatch) {
          const col = orderMatch[1];
          const desc = !!orderMatch[2];
          rows.sort((a, b) => {
            if (a[col] < b[col]) return desc ? 1 : -1;
            if (a[col] > b[col]) return desc ? -1 : 1;
            return 0;
          });
        }
        
        // LIMIT / OFFSET
        const limitMatch = trimmed.match(/limit\s+(\d+)/);
        const offsetMatch = trimmed.match(/offset\s+(\d+)/);
        if (limitMatch) {
          const limit = parseInt(limitMatch[1]);
          const offset = offsetMatch ? parseInt(offsetMatch[1]) : 0;
          rows = rows.slice(offset, offset + limit);
        }
        
        // 处理 COUNT(*)
        if (trimmed.includes('count(*)')) {
          resolve([{ total: rows.length, count: rows.length }]);
          return;
        }
        
        // 处理聚合函数 COALESCE(SUM...)
        if (trimmed.includes('coalesce(sum')) {
          const sumCol = trimmed.match(/sum\(([^)]+)\)/)?.[1];
          const sum = rows.reduce((acc, r) => acc + (parseFloat(r[sumCol]) || 0), 0);
          resolve([{ 'COALESCE(SUM(amount), 0)': sum }]);
          return;
        }
        
        // JOIN处理 (简化)
        const joinMatch = trimmed.match(/join\s+(\w+)\s+(?:as\s+)?(\w+)?\s+on\s+(.+)/);
        if (joinMatch) {
          const joinTable = joinMatch[1];
          const alias = joinMatch[2] || joinTable;
          const onClause = joinMatch[3];
          const joinRows = tables[joinTable] || [];
          const result = [];
          for (const row of rows) {
            const joinCol = onClause.match(/(\w+)\.(\w+)\s*=\s*(\w+)\.(\w+)/);
            if (joinCol) {
              const leftCol = joinCol[2];
              const rightCol = joinCol[4];
              const matched = joinRows.find(jr => jr[rightCol] === row[leftCol]);
              if (matched) {
                const merged = { ...row };
                for (const key of Object.keys(matched)) {
                  merged[alias + '_' + key] = matched[key];
                  if (key === 'nickname') merged[key] = matched[key];
                }
                result.push(merged);
              }
            }
          }
          resolve(result);
          return;
        }
        
        resolve(rows);
        return;
      }
      
      // INSERT
      if (trimmed.startsWith('insert')) {
        const tableMatch = trimmed.match(/into\s+(\w+)/);
        const table = tableMatch ? tableMatch[1] : null;
        if (!table) { resolve({ insertId: 1 }); return; }
        
        const colMatch = trimmed.match(/\(([^)]+)\)/);
        const cols = colMatch ? colMatch[1].split(',').map(c => c.trim()) : [];
        
        if (!tables[table]) tables[table] = [];
        if (!autoIncrement[table]) autoIncrement[table] = 1;
        
        const row = {};
        let paramIdx = 0;
        for (const col of cols) {
          if (col.toLowerCase() === 'id' && !params[paramIdx]) {
            row[col] = autoIncrement[table]++;
          } else {
            row[col] = params[paramIdx];
          }
          paramIdx++;
        }
        
        tables[table].push(row);
        saveToFile();
        resolve({ insertId: row.id || 1, affectedRows: 1 });
        return;
      }
      
      // UPDATE
      if (trimmed.startsWith('update')) {
        const tableMatch = trimmed.match(/update\s+(\w+)/);
        const table = tableMatch ? tableMatch[1] : null;
        if (!table) { resolve({ affectedRows: 0 }); return; }
        
        const setMatches = trimmed.match(/set\s+(.+?)(?:where|$)/);
        const whereMatch = trimmed.match(/where\s+(.+)/);
        
        let rows = tables[table] || [];
        if (whereMatch) {
          const whereStr = whereMatch[1];
          const eqMatches = whereStr.match(/(\w+)\s*=\s*\?/g);
          rows = rows.filter(row => {
            if (!eqMatches) return true;
            let pIdx = 0;
            for (const em of eqMatches) {
              const col = em.match(/(\w+)\s*=/)?.[1];
              const val = params[params.length - eqMatches.length + pIdx];
              if (row[col] != val) return false;
              pIdx++;
            }
            return true;
          });
        }
        
        if (setMatches) {
          const setStr = setMatches[1];
          const setPairs = setStr.split(',').map(s => s.trim());
          for (const row of rows) {
            let pIdx = 0;
            for (const pair of setPairs) {
              const col = pair.match(/(\w+)\s*=/)?.[1];
              if (col) {
                row[col] = params[pIdx];
                pIdx++;
              }
            }
          }
        }
        
        saveToFile();
        resolve({ affectedRows: rows.length });
        return;
      }
      
      // DELETE (simplified as update with status)
      resolve({ affectedRows: 0 });
      
    } catch (err) {
      reject(err);
    }
  });
}

async function transaction(callback) {
  return callback({ execute: query });
}

async function initDatabase() {
  // 初始化表结构
  const initTables = [
    'users', 'rooms', 'game_records', 'player_actions', 
    'chip_transactions', 'admins', 'system_configs', 'room_players'
  ];
  for (const t of initTables) {
    if (!tables[t]) tables[t] = [];
  }
  
  // 插入默认数据
  if (!tables.system_configs || tables.system_configs.length === 0) {
    tables.system_configs = [
      { id: 1, config_key: 'default_initial_chips', config_value: '10000', description: '用户初始筹码' },
      { id: 2, config_key: 'default_small_blind', config_value: '10', description: '默认小盲注' },
      { id: 3, config_key: 'default_big_blind', config_value: '20', description: '默认大盲注' },
      { id: 4, config_key: 'default_think_time', config_value: '30', description: '默认思考时间(秒)' },
      { id: 5, config_key: 'room_auto_disband_minutes', config_value: '30', description: '房间自动解散时间(分钟)' },
    ];
  }
  
  if (!tables.admins || tables.admins.length === 0) {
    tables.admins = [{ id: 1, username: 'admin', password_hash: '$2b$10$YourHashedPasswordHere', role: 'super', last_login_at: null, created_at: new Date().toISOString() }];
  }
  
  saveToFile();
  console.log('Memory database initialized');
}

module.exports = { query, transaction, initDatabase };
