import next from "eslint-config-next";

const eslintConfig = [{ ignores: [".migration-private/**"] }, ...next];

export default eslintConfig;
