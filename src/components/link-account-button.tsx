"use client";

import React from "react";
import { Button } from "./ui/button";
import { getAurinkoAuthUrl } from "~/lib/aurinko";

const LinkAccountButton = () => {
  return (
    <Button
      onClick={async () => {
        console.log("Im in on click");

        const authUrl = await getAurinkoAuthUrl("Google");
        console.log("Redirecting to:", authUrl);
        window.location.href = authUrl;
      }}
    >
      Link Account
    </Button>
  );
};

export default LinkAccountButton;
