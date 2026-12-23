# Entity Relationship Diagram (ERD)
## DAIRYTRACK: Dairy Farm Production & Management System

**Version:** 1.1.0 (December 2026). Column details are in [DATA_DICTIONARY.md](DATA_DICTIONARY.md).

```mermaid
erDiagram
    COW ||--o{ HEALTH_EVENT : "cow"
    USER |o--o{ HEALTH_EVENT : "recorded_by"
    COW ||--o{ BREEDING_EVENT : "cow"
    COW ||--o{ MILK_RECORD : "cow"
    MILK_COLLECTION |o--o{ MILK_RECORD : "collection"
    USER |o--o{ MILK_RECORD : "entered_by"
    USER |o--o| BUYER : "user"
    BUYER ||--o{ SUPPLY_RECORD : "buyer"
    MILK_RATE |o--o{ SUPPLY_RECORD : "rate"
    BUYER ||--o{ PAYMENT : "buyer"
    USER |o--o{ FARM_EXPENSE : "entered_by"
    USER |o--o{ EXPECTED_INCOME : "set_by"
    COW |o--o| PRODUCT : "cow"
    PRODUCT ||--o{ SALE : "product"
    USER |o--o{ SALE : "sold_by"
    USER |o--o{ AUDIT_LOG : "user"

    USER {
        bigint id PK
        string password
        timestamp last_login
        boolean is_superuser
        string username UK
        string first_name
        string last_name
        string email
        boolean is_staff
        boolean is_active
        timestamp date_joined
        string role
        boolean is_self_registered
        timestamp terms_accepted_at
        string terms_version
        boolean email_verified
    }

    COW {
        bigint id PK
        string cow_code UK
        string display_name
        string breed
        date joined_on
        string status
        text notes
        timestamp created_at
        timestamp updated_at
    }

    HEALTH_EVENT {
        bigint id PK
        bigint cow_id FK
        string event_type
        date event_date
        string title
        string medication
        date withdrawal_until
        text notes
        bigint recorded_by_id FK
        timestamp created_at
    }

    BREEDING_EVENT {
        bigint id PK
        bigint cow_id FK
        date service_date
        string sire
        date expected_calving_date
        date dry_off_date
        date actual_calving_date
        string status
        text notes
        timestamp created_at
    }

    MILK_COLLECTION {
        bigint id PK
        date collection_date
        string session
        timestamp recorded_at
        string status
        text notes
        decimal measured_total_litres
    }

    MILK_RECORD {
        bigint id PK
        bigint cow_id FK
        bigint collection_id FK
        date production_date
        string session
        decimal quantity_litres
        bigint entered_by_id FK
        string notes
        timestamp created_at
        timestamp updated_at
    }

    BUYER {
        bigint id PK
        string name UK
        string contact_person
        string phone
        string email
        text address
        boolean is_active
        bigint user_id FK
        timestamp created_at
    }

    MILK_RATE {
        bigint id PK
        decimal rate_per_litre
        date effective_from
        date effective_to
        string notes
        timestamp created_at
    }

    SUPPLY_RECORD {
        bigint id PK
        bigint buyer_id FK
        bigint rate_id FK
        date supply_date
        string session
        decimal quantity_litres
        decimal rate_per_litre_applied
        decimal total_amount
        decimal fat_percent
        decimal snf_percent
        text notes
        timestamp created_at
    }

    PAYMENT {
        bigint id PK
        bigint buyer_id FK
        date payment_date
        decimal amount
        string method
        string reference_no
        text notes
        timestamp created_at
    }

    FARM_EXPENSE {
        bigint id PK
        date expense_date
        string category
        decimal amount
        string description
        string vendor
        boolean ai_categorized
        bigint entered_by_id FK
        timestamp created_at
    }

    EXPECTED_INCOME {
        bigint id PK
        date month UK
        decimal amount
        string note
        bigint set_by_id FK
        timestamp created_at
        timestamp updated_at
    }

    FEED_ITEM {
        bigint id PK
        string name UK
        string unit
        decimal stock_quantity
        decimal reorder_level
        decimal unit_cost
        timestamp updated_at
    }

    PRODUCT {
        bigint id PK
        string name
        string category
        string unit
        decimal unit_price
        boolean track_stock
        decimal stock_quantity
        bigint cow_id FK
        string description
        boolean is_active
        timestamp created_at
        timestamp updated_at
    }

    SALE {
        bigint id PK
        bigint product_id FK
        date sale_date
        string customer_name
        string customer_phone
        decimal quantity
        decimal unit_price
        decimal total_amount
        string payment_method
        string payment_status
        string notes
        bigint sold_by_id FK
        timestamp created_at
    }

    ASSISTANT_USAGE {
        bigint id PK
        date date UK
        bigint input_tokens
        bigint output_tokens
        bigint model_calls
    }

    AUDIT_LOG {
        bigint id PK
        bigint user_id FK
        string entity_name
        string record_id
        string action
        json change_summary
        string ip_address
        timestamp timestamp
    }
```

### Constraints and relationships not visible in the diagram
1. Unique: `MILK_RECORD (cow_id, production_date, session)`, `MILK_COLLECTION (collection_date, session)`, `COW.cow_code`, `BUYER.name`, `BUYER.user_id`, `PRODUCT.cow_id`, `FEED_ITEM.name`, `EXPECTED_INCOME.month`.
2. `SUPPLY_RECORD.rate_per_litre_applied` is a frozen copy of the rate; `rate_id` only records which rate row was used.
3. `AUDIT_LOG` refers to the changed row by text (`entity_name`, `record_id`), not by foreign key.
4. `FEED_ITEM`, `ASSISTANT_USAGE` and `MILK_COLLECTION` have no user column.
5. Deleting a `COW` cascades to `HEALTH_EVENT` and `BREEDING_EVENT`; it is blocked if the cow has milk records or a store listing.
