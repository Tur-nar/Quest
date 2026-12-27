import type { ComponentProps } from "react";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export type LiquidCardProps = Omit<ComponentProps<typeof Card>, "variant">;

export function LiquidCard(props: LiquidCardProps) {
  return <Card variant="liquid" {...props} />;
}

export {
  CardAction as LiquidCardAction,
  CardContent as LiquidCardContent,
  CardDescription as LiquidCardDescription,
  CardFooter as LiquidCardFooter,
  CardHeader as LiquidCardHeader,
  CardTitle as LiquidCardTitle,
};
