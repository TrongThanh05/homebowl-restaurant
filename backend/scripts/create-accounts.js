// backend/scripts/create-accounts.js
import bcrypt from 'bcryptjs';
import sql from 'mssql';

const config = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server: process.env.DB_SERVER,
  database: process.env.DB_NAME,
  port: parseInt(process.env.DB_PORT || '1433', 10),
  options: {
    encrypt: process.env.DB_ENCRYPT === 'true',
    trustServerCertificate: process.env.DB_TRUST_SERVER_CERT !== 'false',
  },
};

const DEFAULT_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || '123456';

const ACCOUNTS = [
  {
    email: 'admin@restaurant.demo',
    role: 'ADMIN',
    fullName: 'Hoàng Quản Trị (Admin)',
    phone: '0912000001',
    position: 'Quản trị hệ thống',
    type: 'employee',
  },
  {
    email: 'manager@restaurant.demo',
    role: 'MANAGER',
    fullName: 'Nguyễn Thị Mai (Manager)',
    phone: '0912000002',
    position: 'Quản lý nhà hàng',
    type: 'employee',
  },
  {
    email: 'customer@restaurant.demo',
    role: 'CUSTOMER',
    fullName: 'Nguyễn Văn An (Customer)',
    phone: '0901000001',
    type: 'customer',
  },
  // Also create @homebowl.com aliases for convenience
  {
    email: 'admin@homebowl.com',
    role: 'ADMIN',
    fullName: 'Admin HomeBowl',
    phone: '0912111001',
    position: 'Quản trị viên',
    type: 'employee',
  },
  {
    email: 'manager@homebowl.com',
    role: 'MANAGER',
    fullName: 'Manager HomeBowl',
    phone: '0912111002',
    position: 'Quản lý cơ sở',
    type: 'employee',
  },
  {
    email: 'customer@homebowl.com',
    role: 'CUSTOMER',
    fullName: 'Khách hàng HomeBowl',
    phone: '0901111001',
    type: 'customer',
  },
];

async function main() {
  console.log('Connecting to database:', config.server, config.database, '...');
  const pool = await sql.connect(config);
  console.log('Connected successfully!\n');

  try {
    // 1. Get or create roles
    const roleMap = {};
    const rolesResult = await pool.request().query('SELECT id, name FROM roles');
    for (const r of rolesResult.recordset) {
      roleMap[r.name.toUpperCase()] = r.id;
    }

    const neededRoles = ['ADMIN', 'MANAGER', 'CUSTOMER'];
    for (const roleName of neededRoles) {
      if (!roleMap[roleName]) {
        console.log(`Role ${roleName} not found. Creating...`);
        const ins = await pool.request()
          .input('name', sql.NVarChar, roleName)
          .query('INSERT INTO roles (name) OUTPUT INSERTED.id VALUES (@name)');
        roleMap[roleName] = ins.recordset[0].id;
        console.log(`Created role ${roleName} with ID: ${roleMap[roleName]}`);
      }
    }

    // 2. Hash password
    const hashedPassword = await bcrypt.hash(DEFAULT_PASSWORD, 10);
    console.log(`Using default password: "${DEFAULT_PASSWORD}" for all created/updated accounts.\n`);

    // 3. Process accounts
    for (const acc of ACCOUNTS) {
      const roleId = roleMap[acc.role.toUpperCase()];
      if (!roleId) {
        console.error(`Cannot find role id for ${acc.role}`);
        continue;
      }

      // Check if user exists
      const userCheck = await pool.request()
        .input('email', sql.NVarChar, acc.email)
        .query('SELECT id, email, role_id FROM users WHERE email = @email');

      let userId;
      if (userCheck.recordset.length > 0) {
        userId = userCheck.recordset[0].id;
        await pool.request()
          .input('userId', sql.Int, userId)
          .input('hash', sql.NVarChar, hashedPassword)
          .input('roleId', sql.Int, roleId)
          .query(`
            UPDATE users
            SET password_hash = @hash,
                role_id = @roleId,
                is_active = 1,
                updated_at = SYSDATETIME()
            WHERE id = @userId
          `);
        console.log(`[UPDATED] User ${acc.email} (ID: ${userId}) -> Role: ${acc.role}`);
      } else {
        const insertUser = await pool.request()
          .input('email', sql.NVarChar, acc.email)
          .input('hash', sql.NVarChar, hashedPassword)
          .input('roleId', sql.Int, roleId)
          .query(`
            INSERT INTO users (email, password_hash, role_id, is_active, created_at)
            OUTPUT INSERTED.id
            VALUES (@email, @hash, @roleId, 1, SYSDATETIME())
          `);
        userId = insertUser.recordset[0].id;
        console.log(`[CREATED] User ${acc.email} (ID: ${userId}) -> Role: ${acc.role}`);
      }

      // Link employee or customer profile
      if (acc.type === 'employee') {
        const empCheck = await pool.request()
          .input('userId', sql.Int, userId)
          .query('SELECT id FROM employees WHERE user_id = @userId');

        if (empCheck.recordset.length > 0) {
          await pool.request()
            .input('userId', sql.Int, userId)
            .input('fullName', sql.NVarChar, acc.fullName)
            .input('phone', sql.VarChar, acc.phone)
            .input('position', sql.NVarChar, acc.position)
            .query(`
              UPDATE employees
              SET full_name = @fullName,
                  phone = @phone,
                  position = @position,
                  is_active = 1
              WHERE user_id = @userId
            `);
        } else {
          await pool.request()
            .input('userId', sql.Int, userId)
            .input('fullName', sql.NVarChar, acc.fullName)
            .input('phone', sql.VarChar, acc.phone)
            .input('position', sql.NVarChar, acc.position)
            .query(`
              INSERT INTO employees (user_id, full_name, phone, position, hired_date, is_active)
              VALUES (@userId, @fullName, @phone, @position, CAST(GETDATE() AS DATE), 1)
            `);
        }
      } else if (acc.type === 'customer') {
        const custCheck = await pool.request()
          .input('userId', sql.Int, userId)
          .query('SELECT id FROM customers WHERE user_id = @userId');

        if (custCheck.recordset.length > 0) {
          await pool.request()
            .input('userId', sql.Int, userId)
            .input('fullName', sql.NVarChar, acc.fullName)
            .input('phone', sql.VarChar, acc.phone)
            .input('email', sql.NVarChar, acc.email)
            .query(`
              UPDATE customers
              SET full_name = @fullName,
                  phone = @phone,
                  email = @email
              WHERE user_id = @userId
            `);
        } else {
          await pool.request()
            .input('userId', sql.Int, userId)
            .input('fullName', sql.NVarChar, acc.fullName)
            .input('phone', sql.VarChar, acc.phone)
            .input('email', sql.NVarChar, acc.email)
            .query(`
              INSERT INTO customers (user_id, full_name, phone, email)
              VALUES (@userId, @fullName, @phone, @email)
            `);
        }
      }
    }

    console.log('\n--- TỔNG KẾT TÀI KHOẢN ĐÃ TẠO / CẬP NHẬT ---');
    console.log('Mật khẩu cho tất cả tài khoản:', DEFAULT_PASSWORD);
    console.log('1. ADMIN:');
    console.log('   - Email: admin@restaurant.demo  (hoặc admin@homebowl.com)');
    console.log('   - Role:  ADMIN');
    console.log('   - Pass:  ' + DEFAULT_PASSWORD);
    console.log('2. MANAGER:');
    console.log('   - Email: manager@restaurant.demo (hoặc manager@homebowl.com)');
    console.log('   - Role:  MANAGER');
    console.log('   - Pass:  ' + DEFAULT_PASSWORD);
    console.log('3. CUSTOMER:');
    console.log('   - Email: customer@restaurant.demo (hoặc customer@homebowl.com)');
    console.log('   - Role:  CUSTOMER');
    console.log('   - Pass:  ' + DEFAULT_PASSWORD);
    console.log('--------------------------------------------------');

  } catch (err) {
    console.error('Error during execution:', err);
    process.exitCode = 1;
  } finally {
    await pool.close();
  }
}

main();
