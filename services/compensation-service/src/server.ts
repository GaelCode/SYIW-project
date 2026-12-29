import { createServer } from "node:http";
import { GraphQLError } from "graphql";
import { createSchema, createYoga } from "graphql-yoga";

type CompensationInput = {
  claimedAmount: string;
  maxAmount: string;
  coverageRate: string;
  deductible: string;
};

function toCents(value: string, field: string): bigint {
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(value)) {
    throw new GraphQLError(`Montant invalide pour ${field}`);
  }

  const [euros, fraction = ""] = value.split(".");
  return BigInt(euros + fraction.padEnd(2, "0"));
}

function toEuros(cents: bigint): string {
  return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}

const schema = createSchema({
  typeDefs: /* GraphQL */ `
    input CompensationInput {
      claimedAmount: String!
      maxAmount: String!
      coverageRate: String!
      deductible: String!
    }

    type Compensation {
      eligibleAmount: String!
      payableAmount: String!
    }

    type Query {
      calculateCompensation(input: CompensationInput!): Compensation!
    }
  `,
  resolvers: {
    Query: {
      calculateCompensation(_parent, { input }: { input: CompensationInput }) {
        const claimed = toCents(input.claimedAmount, "claimedAmount");
        const cap = toCents(input.maxAmount, "maxAmount");
        const deductible = toCents(input.deductible, "deductible");

        if (!/^(0(\.\d{1,4})?|1(\.0{1,4})?)$/.test(input.coverageRate)) {
          throw new GraphQLError("Le taux doit être compris entre 0 et 1, avec au plus 4 décimales");
        }

        const [units, fraction = ""] = input.coverageRate.split(".");
        const rate = BigInt(units + fraction.padEnd(4, "0"));

        const eligible = claimed < cap ? claimed : cap;
        // Taux exprimé sur 10 000. Arrondi au centime le plus proche.
        const covered = (eligible * rate + 5_000n) / 10_000n;
        const payable = covered > deductible ? covered - deductible : 0n;

        return {
          eligibleAmount: toEuros(eligible),
          payableAmount: toEuros(payable),
        };
      },
    },
  },
});

const yoga = createYoga({ schema, graphqlEndpoint: "/graphql", graphiql: true });
const port = Number(process.env.PORT ?? 3007);

createServer((req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok" }));
    return;
  }
  return yoga(req, res);
}).listen(port, "0.0.0.0", () => {
  console.log(`compensation-service écoute sur le port ${port}`);
});