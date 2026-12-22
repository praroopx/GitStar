-- From now on, nobody signs in before they opened the link in an email. Whoever was here before that rule keeps their way in.
update "user" set "emailVerified" = true where not "emailVerified";
