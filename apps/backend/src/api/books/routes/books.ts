/**
 * The daily books: bank and cash accounts, transactions, salaries. Every route needs
 * a signed-in staff member; the controllers check the role and the branch.
 */
const staff = { policies: ["global::is-staff"] };
const route = (method: string, path: string, handler: string) => ({ method, path, handler, config: staff });

export const booksRoutes = [
  route("GET", "/books/dashboard", "daybook.dashboard"),
  route("GET", "/books/day", "daybook.day"),

  route("GET", "/books/accounts", "accounts.list"),
  route("POST", "/books/accounts", "accounts.save"),
  route("GET", "/books/accounts/:id", "accounts.get"),
  route("PUT", "/books/accounts/:id", "accounts.save"),
  route("PUT", "/books/accounts/:id/statement", "accounts.statement"),

  route("GET", "/books/entries", "entries.list"),
  route("POST", "/books/entries", "entries.create"),
  route("GET", "/books/entries/:id", "entries.get"),
  route("PUT", "/books/entries/:id", "entries.update"),
  route("POST", "/books/entries/:id/void", "entries.void"),

  route("GET", "/books/categories", "categories.list"),
  route("POST", "/books/categories", "categories.save"),
  route("PUT", "/books/categories/:id", "categories.save"),

  route("GET", "/books/employees", "employees.list"),
  route("POST", "/books/employees", "employees.save"),
  route("GET", "/books/employees/staff", "employees.staffOptions"),
  route("GET", "/books/employees/:id", "employees.get"),
  route("PUT", "/books/employees/:id", "employees.save"),
  route("POST", "/books/employees/:id/advance", "employees.advance"),

  route("GET", "/books/payslips", "payslips.list"),
  route("POST", "/books/payslips", "payslips.create"),
  route("POST", "/books/payslips/generate", "payslips.generate"),
  route("GET", "/books/payslips/:id", "payslips.get"),
  route("PUT", "/books/payslips/:id", "payslips.update"),
  route("DELETE", "/books/payslips/:id", "payslips.remove"),
  route("POST", "/books/payslips/:id/pay", "payslips.pay"),
  route("POST", "/books/payslips/:id/unpay", "payslips.unpay"),

  route("GET", "/books/reports/categories", "reports.categories"),
  route("GET", "/books/reports/monthly", "reports.monthly"),
];

export default { routes: booksRoutes };
