-- NitesFinance: importação também aceita planilha do Excel (.xlsx)
alter table public.imports drop constraint imports_file_format_check;
alter table public.imports
  add constraint imports_file_format_check check (file_format in ('ofx', 'csv', 'xlsx'));
