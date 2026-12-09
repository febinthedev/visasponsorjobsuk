import { assertLocalDatabase } from "./local-database";

// Runs before every test file, on the addresses the tests actually use.
assertLocalDatabase(process.env);
