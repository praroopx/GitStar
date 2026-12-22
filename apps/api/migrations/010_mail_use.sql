-- How many emails strangers caused today, for the whole site. Accounts are free, so a limit for each person is not enough.
create table mail_use (
  day date not null default current_date,
  kind text not null,
  sent int not null,
  primary key (day, kind)
);
grant select, insert, update on mail_use to crm_app;
